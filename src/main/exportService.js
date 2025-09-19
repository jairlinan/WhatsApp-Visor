const fs = require('fs');
const path = require('path');
const archiver = require('archiver');
const { dialog } = require('electron');

/**
 * Crea un servicio de exportación de chats.
 * @param {object} db - Objeto que contiene las instancias de las colecciones nedb (ej. db.chats).
 */
function createExportService(db) {
  // La guarda ahora debe verificar si db.chats existe y es un objeto Datastore válido.
  if (!db || !db.chats || typeof db.chats.findOne !== 'function') {
    console.error('Error: se intentó crear ExportService con una instancia de DB (nedb) no válida.');
    return {
      exportChatToZip: () => Promise.resolve({
        success: false,
        message: 'Error interno: El servicio de exportación no está inicializado correctamente (nedb).'
      })
    };
  }

  return {
    /**
     * Exporta un chat completo comprimiendo su carpeta de origen.
     * @param {number} chatId - El ID del chat a exportar.
     * @returns {Promise<{success: boolean, message: string}>}
     */
    async exportChatToZip(chatId) {
      try {
        // 1. Obtener la ruta de origen del chat desde la base de datos (nedb)
        const chat = await new Promise((resolve, reject) => {
          db.chats.findOne({ _id: chatId }, (err, doc) => { // Usar _id para buscar en nedb
            if (err) reject(err);
            else resolve(doc);
          });
        });

        if (!chat || !chat.folder_path) { // Usar folder_path en lugar de source_path
          return { success: false, message: 'La ruta de origen para este chat no se encontró en la base de datos. Por favor, re-importa el chat si es necesario.' };
        }

        const sourcePath = chat.folder_path; // Usar folder_path
        if (!fs.existsSync(sourcePath)) {
          return { success: false, message: `La carpeta de origen no existe: ${sourcePath}` };
        }

        // 2. Pedir al usuario la ubicación para guardar el archivo
        const { canceled, filePath } = await dialog.showSaveDialog({
          title: 'Exportar Chat',
          defaultPath: `Chat de WhatsApp con ${chat.name}.zip`,
          filters: [{ name: 'Archivos ZIP', extensions: ['zip'] }]
        });

        if (canceled || !filePath) {
          return { success: false, message: 'Exportación cancelada por el usuario.' };
        }

        // 3. Crear el archivo ZIP desde la carpeta de origen
        const output = fs.createWriteStream(filePath);
        const archive = archiver('zip', { zlib: { level: 9 } });

        return new Promise((resolve, reject) => {
          output.on('close', () => {
            console.log(`${archive.pointer()} total bytes`);
            console.log('Archiver ha finalizado y el stream de salida se ha cerrado.');
            resolve({ success: true, message: `Chat exportado con éxito en ${filePath}` });
          });

          archive.on('error', (err) => {
            console.error('Error al crear el archivo ZIP:', err);
            reject(err);
          });

          archive.pipe(output);

          // Añadir la carpeta de origen al ZIP
          archive.directory(sourcePath, false);

          archive.finalize();
        });

      } catch (error) {
        console.error('Error al exportar el chat (nedb):', error);
        return { success: false, message: 'Ocurrió un error durante la exportación.' };
      }
    }
  };
}

module.exports = { createExportService };