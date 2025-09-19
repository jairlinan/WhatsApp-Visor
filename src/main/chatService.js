const fs = require('fs').promises;
const path = require('path');
const { app } = require('electron');

/**
 * Lógica de negocio para consultar datos de chats con NeDB.
 * @param {object} db - Objeto con las colecciones de NeDB (db.chats, db.messages, etc.).
 */
function createChatService(db) {

  // Definición de categorías de archivos para el navegador de medios.
  const FILE_CATEGORIES = {
    images: ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg'],
    videos: ['mp4', 'avi', 'mov', 'wmv', 'flv', 'webm', 'mkv'],
    documents: ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'rtf', 'csv', 'json', 'xml', 'vcf'],
    music: ['mp3', 'wav', 'aac', 'flac', 'ogg', 'm4a', 'opus'], // 'opus' para notas de voz
  };

  /**
   * Determina la categoría de un archivo basándose en su extensión.
   * @param {string} filename - El nombre del archivo.
   * @returns {string} La categoría del archivo.
   */
  function getFileTypeFromExtension(filename) {
    const extension = filename.split('.').pop().toLowerCase();
    for (const category in FILE_CATEGORIES) {
      if (FILE_CATEGORIES[category].includes(extension)) {
        return category;
      }
    }
    return 'general'; // Categoría por defecto para .zip, .rar, etc.
  }

  // Regex para encontrar URLs en el texto de un mensaje.
  const URL_REGEX = /https?:\/\/[^\s/$.?#].[^\s]*/gi;

  /**
   * Formatea los mensajes para que coincidan con la estructura que espera el frontend,
   * aplanando el objeto de adjunto.
   * @param {Array<Object>} messages - La lista de mensajes desde la DB.
   * @returns {Array<Object>}
   */
  const formatMessages = (messages) => {
    // --- MEJORA DE SEGURIDAD Y ROBUSTEZ: Convertir rutas absolutas a relativas ---
    // Se convierten las rutas absolutas de la DB a rutas relativas al directorio `userData`.
    // Esto evita exponer la estructura de archivos del sistema al renderer y funciona
    // independientemente de dónde esté instalada la app.
    const userDataPath = app.getPath('userData');

    return messages.map(m => {
        if (m.attachment && (m.attachment.filepath || m.attachment.thumbnail_path)) {
            const { attachment, ...rest } = m;
            const newAttachment = { ...attachment };

            if (newAttachment.filepath) {
                // Convert to relative path AND normalize separators for URL usage
                newAttachment.filepath = path.relative(userDataPath, newAttachment.filepath).replace(/\\/g, '/'); // <-- CORRECCIÓN
            }

            if (newAttachment.thumbnail_path) {
                // Convert to relative path AND normalize separators for URL usage
                newAttachment.thumbnail_path = path.relative(userDataPath, newAttachment.thumbnail_path).replace(/\\/g, '/'); // <-- CORRECCIÓN
            }
            // Return the message with the nested attachment object containing relative paths
            return { ...rest, attachment: newAttachment };
        }
        return m;
    });
  }

  return {
    /**
     * Obtiene una lista de todos los chats importados, ordenados por el más reciente.
     * Incluye una vista previa del último mensaje.
     * @returns {Promise<Array<Object>>}
     */
    async getChatList() {
      return new Promise((resolve, reject) => {
        db.chats.find({}).sort({ last_message_time: -1 }).exec(async (err, chats) => {
          if (err) {
            return reject(err);
          }

          for (const chat of chats) {
            const lastMessage = await new Promise((resolveMsg, rejectMsg) => {
              db.messages
                .findOne({ chat_id: chat._id })
                .sort({ timestamp: -1 })
                .exec((err, msg) => {
                  if (err) return rejectMsg(err);
                  resolveMsg(msg);
                });
            });

            if (lastMessage) {
              chat.last_message_text = lastMessage.text;
              chat.last_message_sender = lastMessage.sender;
            } else {
              chat.last_message_text = 'No hay mensajes todavía.';
              chat.last_message_sender = '';
            }
          }
          resolve(chats);
        });
      });
    },

    /**
     * Obtiene una página de mensajes de un chat específico, ordenados para su visualización.
     * @param {string} chatId - El ID del chat a consultar.
     * @param {object} options - Opciones de paginación.
     * @returns {Promise<Array<Object>>}
     */
    async getMessagesForChat(chatId, { limit = 50, beforeTimestamp = null, searchTerm = null }) {
        console.log(`[chatService] getMessagesForChat: Buscando mensajes para chatId: ${chatId}`);
        return new Promise((resolve, reject) => {
            const query = { chat_id: chatId };
            if (beforeTimestamp) {
                query.timestamp = { $lt: beforeTimestamp };
            }
            
            db.messages
                .find(query)
                .sort({ timestamp: -1 })
                .limit(limit)
                .exec((err, messages) => {
                    if (err) {
                        console.error(`[chatService] getMessagesForChat: Error al buscar mensajes para chatId: ${chatId}`, err);
                        return reject(err);
                    }
                    console.log(`[chatService] getMessagesForChat: Encontrados ${messages.length} mensajes para chatId: ${chatId}`);
                    const formattedMessages = formatMessages(messages);
                    resolve(formattedMessages.reverse());
                });
        });
    },

    /**
     * Busca mensajes dentro de un chat específico.
     * @param {string} chatId - El ID del chat donde buscar.
     * @param {string} searchTerm - El término de búsqueda.
     * @returns {Promise<Array<Object>>}
     */
    async searchMessagesInChat(chatId, searchTerm) {
        return new Promise((resolve, reject) => {
            // Split the search term into words, filter out empty strings
            const searchWords = searchTerm.trim().split(/\s+/).filter(word => word.length > 0);

            let query = { chat_id: chatId };

            if (searchWords.length > 0) {
                // Construct a regex that matches messages containing ALL search words, case-insensitive.
                // This uses positive lookahead assertions for each word.
                // Example: for "hello world", regex will be `(?=.*hello)(?=.*world).*`
                const regexParts = searchWords.map(word => `(?=.*${word.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&')})`);
                const combinedRegex = new RegExp(`${regexParts.join('')}.*`, 'i');
                query.text = { $regex: combinedRegex };
            } else {
                resolve([]); // If no search words, return an empty array
                return;
            }

            db.messages
                .find(query)
                .sort({ timestamp: 1 })
                .exec((err, messages) => {
                    if (err) {
                        return reject(err);
                    }
                    resolve(formatMessages(messages));
                });
        });
    },

    /**
     * Obtiene mensajes de un chat dentro de un rango de fechas específico.
     * @param {string} chatId - El ID del chat a consultar.
     * @param {number} startDate - Timestamp de inicio (segundos).
     * @param {number} endDate - Timestamp de fin (segundos).
     * @returns {Promise<Array<Object>>}
     */
    async getMessagesByDateRange(chatId, startDate, endDate) {
        return new Promise((resolve, reject) => {
            const query = {
                chat_id: chatId,
                timestamp: { $gte: startDate, $lte: endDate }
            };

            db.messages
                .find(query)
                .sort({ timestamp: 1 })
                .exec((err, messages) => {
                    if (err) {
                        return reject(err);
                    }
                    resolve(formatMessages(messages));
                });
        });
    },

    /**
     * Elimina una conversación completa, incluyendo todos sus mensajes, archivos adjuntos y carpeta física.
     * @param {string} chatId - El ID del chat a eliminar.
     * @returns {Promise<{success: boolean, message: string}>}
     */
    async deleteChat(chatId) {
        return new Promise((resolve, reject) => {
            // First, get the chat to know the folder path
            db.chats.findOne({ _id: chatId }, (err, chat) => {
                if (err) return reject(err);
                if (!chat) return reject(new Error('Chat not found'));

                const folderPath = chat.folder_path;

                // Delete all messages for this chat (attachments are embedded)
                const messageDeletePromise = new Promise((resolveMsg) => {
                    db.messages.remove({ chat_id: chatId }, { multi: true }, (err, numRemoved) => {
                        if (err) return reject(err);
                        console.log(`Deleted ${numRemoved} messages for chat ${chatId}`);
                        resolveMsg();
                    });
                });

                // Delete the chat itself
                const chatDeletePromise = new Promise((resolveChat) => {
                    db.chats.remove({ _id: chatId }, {}, (err, numRemoved) => {
                        if (err) return reject(err);
                        console.log(`Deleted chat ${chatId} from database`);
                        resolveChat();
                    });
                });

                // Delete physical folder
                const folderDeletePromise = (async () => {
                    try {
                        if (folderPath) {
                            await fs.rm(folderPath, { recursive: true, force: true });
                            console.log(`Deleted physical folder: ${folderPath}`);
                        }
                    } catch (error) {
                        console.error(`Error deleting physical folder ${folderPath}:`, error);
                        // Don't fail the entire operation if folder deletion fails
                        // (maybe folder doesn't exist or permissions issue)
                    }
                })();

                // Wait for all deletions to complete
                Promise.all([messageDeletePromise, chatDeletePromise, folderDeletePromise])
                    .then(() => {
                        resolve({ success: true, message: 'Conversación eliminada exitosamente.' });
                    })
                    .catch(reject);
            });
        });
    },

    /**
     * Encuentra todos los archivos y enlaces de un chat y los categoriza.
     * @param {string} chatId - El ID del chat a escanear.
     * @returns {Promise<Object>} Un objeto con los archivos y enlaces categorizados.
     */
    async getChatFiles(chatId) {
      return new Promise((resolve, reject) => {
        // Busca todos los mensajes del chat, ordenados por más reciente primero.
        db.messages.find({ chat_id: chatId }).sort({ timestamp: -1 }).exec((err, messages) => {
          if (err) {
            return reject(err);
          }

          const categorizedFiles = {
            images: [],
            videos: [],
            documents: [],
            music: [],
            general: [],
            links: [],
          };

          const userDataPath = app.getPath('userData');

          for (const msg of messages) {
            // 1. Categorizar archivos adjuntos
            if (msg.attachment && msg.attachment.filepath) {
              const fileType = getFileTypeFromExtension(msg.attachment.filename);
              const relativeFilepath = path.relative(userDataPath, msg.attachment.filepath).replace(/\\/g, '/');
              const relativeThumbnailPath = msg.attachment.thumbnail_path
                ? path.relative(userDataPath, msg.attachment.thumbnail_path).replace(/\\/g, '/')
                : null;

              categorizedFiles[fileType].push({
                ...msg.attachment,
                filepath: relativeFilepath,
                thumbnail_path: relativeThumbnailPath,
                sender: msg.sender,
                timestamp: msg.timestamp,
                message_id: msg._id,
              });
            }

            // 2. Extraer enlaces del texto
            const urls = (msg.text || '').match(URL_REGEX) || [];
            urls.forEach(url => {
              categorizedFiles.links.push({
                url: url,
                sender: msg.sender,
                timestamp: msg.timestamp,
                message_id: msg._id,
              });
            });
          }
          resolve(categorizedFiles);
        });
      });
    }
  };
}

module.exports = { createChatService };