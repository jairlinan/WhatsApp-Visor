const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const { app } = require('electron');
const sharp = require('sharp');
const ffmpegStatic = require('ffmpeg-static');
const extract = require('extract-zip');
const ffmpeg = require('fluent-ffmpeg');
ffmpeg.setFfmpegPath(ffmpegStatic);

const { parseChat } = require('./chatParser');

// --- Directorios de la aplicación (MEJORA: Usar el directorio de datos del usuario) ---
const CHATS_REPO_DIR = path.join(app.getPath('userData'), 'filesWhatsApp');
const THUMBNAILS_DIR = path.join(app.getPath('userData'), 'thumbnails');

// Asegurarse de que existan los directorios
if (!fs.existsSync(CHATS_REPO_DIR)) {
  fs.mkdirSync(CHATS_REPO_DIR, { recursive: true });
}
if (!fs.existsSync(THUMBNAILS_DIR)) {
  fs.mkdirSync(THUMBNAILS_DIR, { recursive: true });
}

/**
 * Copia una carpeta de forma recursiva.
 * @param {string} src - Ruta de origen.
 * @param {string} dest - Ruta de destino.
 */
async function copyFolderRecursive(src, dest) {
    await fsp.mkdir(dest, { recursive: true });
    const entries = await fsp.readdir(src, { withFileTypes: true });
    for (let entry of entries) {
        const srcPath = path.join(src, entry.name);
        const destPath = path.join(dest, entry.name);
        if (entry.isDirectory()) {
            await copyFolderRecursive(srcPath, destPath);
        } else {
            await fsp.copyFile(srcPath, destPath);
        }
    }
}

async function generateThumbnail(originalFilePath, thumbnailFileName, fileType) {
  const thumbnailPath = path.join(THUMBNAILS_DIR, thumbnailFileName);
  try {
    if (fileType === 'image') {
      await sharp(originalFilePath)
        .resize(100, 100, { fit: 'inside' })
        .toFile(thumbnailPath);
      return thumbnailPath;
    } else if (fileType === 'video') {
      return new Promise((resolve, reject) => {
        ffmpeg(originalFilePath)
          .screenshots({
            timestamps: ['00:00:01'],
            filename: thumbnailFileName,
            folder: THUMBNAILS_DIR,
            size: '100x?',
          })
          .on('end', () => resolve(thumbnailPath))
          .on('error', (err) => {
            console.error(`Error al generar miniatura de video para ${originalFilePath}:`, err);
            resolve(null);
          });
      });
    }
    return null;
  } catch (error) {
    console.error(`Error general al generar miniatura para ${originalFilePath}:`, error);
    return null;
  }
}

/**
 * Handles a zip file by decompressing it into a temporary directory.
 * This function creates a folder with the same name as the zip file in the OS's temp directory,
 * extracts the content into it, and returns the path to this new folder.
 * @param {string} zipPath - The absolute path to the .zip file.
 * @returns {Promise<{success: boolean, path?: string, message?: string}>}
 */
async function decompressChat(zipPath) {
  const zipName = path.basename(zipPath, '.zip');
  // Create a unique directory inside temp to avoid conflicts
  const tempDir = path.join(app.getPath('temp'), 'whatsapp-viewer-imports');
  const extractedFolderPath = path.join(tempDir, zipName);

  try {
    // Ensure the extraction path is clean
    if (fs.existsSync(extractedFolderPath)) {
      await fsp.rm(extractedFolderPath, { recursive: true, force: true });
    }
    
    await extract(zipPath, { dir: extractedFolderPath });
    console.log(`[importService] Archivo ${zipPath} descomprimido en ${extractedFolderPath}`);
    return { success: true, path: extractedFolderPath };
  } catch (error) {
    console.error(`[importService] Error al descomprimir ${zipPath}:`, error);
    return { success: false, message: `No se pudo descomprimir el archivo: ${error.message}` };
  }
}

/**
 * Lógica de negocio para importar chats de WhatsApp con NeDB.
 * @param {object} db - Objeto con las colecciones de NeDB (db.chats, db.messages).
 */
function createImportService(db) {
  return {
    /**
     * Imports a chat from a given path, which can be a .zip file or a folder.
     * It handles decompression if necessary, then calls the folder import logic.
     * @param {string} sourcePath - Path to the .zip file or chat folder.
     * @returns {Promise<Object>}
     */
    async importFromPath(sourcePath) {
      const stats = await fsp.stat(sourcePath);
      let folderToImport = sourcePath;
      let isTemp = false;

      if (stats.isFile() && path.extname(sourcePath).toLowerCase() === '.zip') {
        const decompressResult = await decompressChat(sourcePath);
        if (!decompressResult.success) {
          return decompressResult;
        }
        folderToImport = decompressResult.path;
        isTemp = true;
      } else if (!stats.isDirectory()) {
        return { success: false, message: 'La ruta seleccionada no es una carpeta ni un archivo .zip válido.' };
      }

      const importResult = await this.importChatFolder(folderToImport);

      // --- LÓGICA DE LIMPIEZA CENTRALIZADA ---
      if (isTemp && importResult.success) {
        await fsp.rm(folderToImport, { recursive: true, force: true }); // Elimina la carpeta temporal
        await fsp.rm(sourcePath, { force: true }); // Elimina el .zip original
        console.log(`[importService] Limpieza completada: ${folderToImport} y ${sourcePath} eliminados.`);
      }

      return importResult;
    },

    async importChatFolder(originalFolderPath) {
      const chatName = path.basename(originalFolderPath);
      const cleanChatName = chatName.replace(/^Chat de WhatsApp con /i, '').trim();
      const repoChatPath = path.join(CHATS_REPO_DIR, chatName);
      try {
        // --- 1. Copiar la carpeta al repositorio interno ---
        if (fs.existsSync(repoChatPath)) {
            return { success: false, message: 'Este chat ya ha sido importado previamente.', data: null };
        }
        await copyFolderRecursive(originalFolderPath, repoChatPath);

        // --- 2. Detectar dinámicamente el archivo .txt ---
        const filesInRepo = await fsp.readdir(repoChatPath);
        const chatFileName = filesInRepo.find(file => file.toLowerCase().endsWith('.txt'));

        if (!chatFileName) {
          await fsp.rm(repoChatPath, { recursive: true, force: true });
          return { success: false, message: 'No se encontró un archivo .txt en la carpeta seleccionada.', data: null };
        }
        const chatFilePath = path.join(repoChatPath, chatFileName);

        // --- 3. Leer y parsear el chat ---
        const chatContent = await fsp.readFile(chatFilePath, 'utf-8');
        const parsedMessages = parseChat(chatContent);
        if (parsedMessages.length === 0) {
          await fsp.rm(repoChatPath, { recursive: true, force: true });
          return { success: false, message: 'No se encontraron mensajes en el archivo de chat.', data: null };
        }

        // --- 4. Insertar en la base de datos ---
        const lastMessageTime = parsedMessages.length > 0 ? parsedMessages[parsedMessages.length - 1].timestamp : Math.floor(Date.now() / 1000);
        const chatDoc = {
            name: cleanChatName,
            folder_path: repoChatPath,
            last_message_time: lastMessageTime,
            imported_at: Math.floor(Date.now() / 1000),
        };

        const newChat = await new Promise((resolve, reject) => {
            db.chats.insert(chatDoc, (err, doc) => err ? reject(err) : resolve(doc));
        });
        const chatId = newChat._id;

        const messagesToInsert = parsedMessages.map(msg => {
            const messageDoc = {
              chat_id: chatId,
              sender: msg.sender,
              timestamp: msg.timestamp,
              text: msg.text,
              message_type: msg.messageType,
              attachment: null
            };
      
            if (msg.messageType === 'media' && msg.attachment) {
              const attachmentPath = path.join(repoChatPath, msg.attachment.filename);
              messageDoc.attachment = {
                  filename: msg.attachment.filename,
                  filepath: attachmentPath,
                  thumbnail_path: null
              };
            }
            return messageDoc;
        });

        const insertedMessages = await new Promise((resolve, reject) => {
            db.messages.insert(messagesToInsert, (err, docs) => err ? reject(err) : resolve(docs));
        });

        // --- 5. Generar miniaturas en segundo plano ---
        (async () => {
            const messagesWithMedia = insertedMessages.filter(m => m.attachment);
    
            for (const msg of messagesWithMedia) {
                const fileExt = msg.attachment.filename.split('.').pop().toLowerCase();
                let thumbnailFileName = null;
                let fileType = null;
    
                if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(fileExt)) {
                    thumbnailFileName = `${path.parse(msg.attachment.filename).name}-thumb.webp`;
                    fileType = 'image';
                } else if (['mp4', 'mov', 'avi', 'mkv', 'webm'].includes(fileExt)) {
                    thumbnailFileName = `${path.parse(msg.attachment.filename).name}-thumb.png`;
                    fileType = 'video';
                }
    
                if (thumbnailFileName && fileType) {
                    const generatedPath = await generateThumbnail(
                        msg.attachment.filepath,
                        thumbnailFileName,
                        fileType
                    );
    
                    if (generatedPath) {
                        await new Promise((resolve, reject) => {
                            db.messages.update(
                                { _id: msg._id },
                                { $set: { 'attachment.thumbnail_path': generatedPath } },
                                {},
                                (err) => { if (err) reject(err); resolve(); }
                            );
                        });
                    }
                }
            }
        })().catch(err => console.error('Error en la generación de miniaturas en segundo plano:', err));

        // --- 6. LÓGICA DE ELIMINACIÓN MOVIDA ---
        // La eliminación de la carpeta de origen ahora se gestiona en `importFromPath`
        // para evitar borrar accidentalmente las carpetas originales del usuario.

        return {
          success: true,
          message: `Chat "${cleanChatName}" importado con éxito.`,
          data: { chatId, messageCount: insertedMessages.length }
        };

      } catch (error) {
        console.error(`Error al importar el chat desde ${originalFolderPath}:`, error);
        let message = 'Error interno al importar el chat.';
        if (error.code === 'ENOENT') {
          message = 'La carpeta o el archivo de chat no se encontró durante el proceso.';
        }
        // Limpieza en caso de error
        if (fs.existsSync(repoChatPath)) {
            await fsp.rm(repoChatPath, { recursive: true, force: true }).catch(err => console.error(`Error al limpiar la carpeta ${repoChatPath}:`, err));
        }
        return { success: false, message, data: null };
      }
    }
  };
}

module.exports = { createImportService };