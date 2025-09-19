const { ipcMain, dialog, app, shell, clipboard } = require('electron');
const fsp = require('fs/promises');
const path = require('path');
const argon2 = require('argon2');
const keytar = require('keytar');

let loggedInUser = null;
let _initializeDatabase;
let _getDb;
let _chatService;
let _importService;
let _exportService;
let _settingsService;
let _authService;

const { createAuthService } = require('./authService');
const { createChatService } = require('./chatService');
const { createImportService } = require('./importService');
const { createExportService } = require('./exportService');
const { createSettingsService } = require('./settingsService');

// Ruta base segura para los archivos de los chats, centralizada aquí.
const CHAT_FILES_BASE_DIR = path.join(app.getPath('userData'), 'filesWhatsApp');

/**
 * Construye una ruta de archivo absoluta y segura a partir de una ruta relativa.
 * Valida que la ruta resultante esté contenida dentro del directorio de datos del usuario.
 * @param {string} relativePath - La ruta relativa del archivo.
 * @returns {string|null} La ruta absoluta segura o null si la validación falla.
 */
function getSafeAbsolutePath(relativePath) {
  if (!relativePath || typeof relativePath !== 'string') {
    console.warn('getSafeAbsolutePath: Se recibió una ruta inválida o no es un string.');
    return null;
  }

  const userDataPath = app.getPath('userData');
  const absolutePath = path.join(userDataPath, relativePath);

  // Validación de seguridad para prevenir ataques de "Path Traversal".
  if (!path.resolve(absolutePath).startsWith(userDataPath)) {
    console.warn(`Intento de acceso a ruta no autorizada bloqueado: ${absolutePath}`);
    return null;
  }
  return absolutePath;
}

// Nueva función para encapsular la lógica de inicio de sesión y la inicialización de servicios
async function performLogin(username, password, rememberMe) {
  try {
    _initializeDatabase();
    const db = _getDb();
    _authService = createAuthService(db);

    // 1. Intentar iniciar sesión. El servicio authService maneja la apertura de la BD.
    const result = await _authService.loginUser(username, password);

    if (result.success) {
      // 2. Si el login es exitoso, inicializar el resto de los servicios.
      loggedInUser = username;
      // Lógica de recordar contraseña eliminada por seguridad.
      // Ahora solo se recordará el nombre de usuario.
      _chatService = createChatService(db);
      _importService = createImportService(db);
      _exportService = createExportService(db);
      _settingsService = createSettingsService(db);
      result.username = username;
    }
    return result;
  } catch (error) {
    console.error('Error al iniciar sesión en performLogin:', error);
    return { success: false, message: 'Ocurrió un error interno al iniciar sesión.' };
  }
}

function setupIpcHandlers({ initializeDatabase, getDb }) {
  _initializeDatabase = initializeDatabase;
  _getDb = getDb;

  ipcMain.handle('auth:register', async (event, name, lastname, username, password) => {
    try {
      _initializeDatabase();
      const db = _getDb();
      _authService = createAuthService(db);
      const result = await _authService.registerUser(name, lastname, username, password);
      return result;
    } catch (error) {
      console.error('IPC: Error al registrar usuario:', error);
      return { success: false, message: 'Ocurrió un error interno.' };
    }
  });

  ipcMain.handle('auth:login', async (event, { username, password, rememberMe }) => {
    // Ahora este manejador simplemente llama a la nueva función performLogin
    return await performLogin(username, password, rememberMe);
  });

  ipcMain.handle('import:chat', async (event, sourcePath) => {
      try {
          if (!_importService) throw new Error('Servicios no inicializados.');
          return await _importService.importFromPath(sourcePath);
      } catch (error) {
          return { success: false, message: `Error al iniciar la importación: ${error.message}` };
      }
  });

  ipcMain.handle('chats:get-list', async (_event) => {
    try {
      if (!_chatService) throw new Error('Servicios no inicializados.');
      const chats = await _chatService.getChatList();
      return { success: true, data: chats };
    } catch (error) {
      console.error('Error en IPC chats:get-list:', error);
      return { success: false, message: 'Error al obtener la lista de chats.' };
    }
  });

  ipcMain.handle('chats:get-messages', async (_event, chatId, options) => {
    try {
      if (!_chatService) throw new Error('Servicios no inicializados.');
      const messages = await _chatService.getMessagesForChat(chatId, options);
      return { success: true, data: messages };
    } catch (error) {
      console.error(`Error en IPC chats:get-messages para chatId ${chatId}:`, error);
      return { success: false, message: 'Error al obtener los mensajes.' };
    }
  });

  ipcMain.handle('chats:get-files', async (_event, chatId) => {
    try {
      if (!_chatService) throw new Error('Servicios no inicializados.');
      const files = await _chatService.getChatFiles(chatId);
      return { success: true, data: files };
    } catch (error) {
      console.error(`Error en IPC chats:get-files para chatId ${chatId}:`, error);
      return { success: false, message: 'Error al obtener los archivos del chat.' };
    }
  });

  ipcMain.handle('chats:search-messages', async (_event, chatId, searchTerm) => {
    try {
      if (!_chatService) throw new Error('Servicios no inicializados.');
      const messages = await _chatService.searchMessagesInChat(chatId, searchTerm);
      return { success: true, data: messages };
    } catch (error) {
      console.error(`Error en IPC chats:search-messages para chatId ${chatId}:`, error);
      return { success: false, message: 'Error al buscar mensajes.' };
    }
  });

  ipcMain.handle('chats:get-messages-by-date', async (_event, chatId, startDate, endDate) => {
    try {
      if (!_chatService) throw new Error('Servicios no inicializados.');
      const messages = await _chatService.getMessagesByDateRange(chatId, startDate, endDate);
      const clonedMessages = JSON.parse(JSON.stringify(messages));
      return { success: true, data: clonedMessages };
    } catch (error) {
      console.error(`Error en IPC chats:get-messages-by-date para chatId ${chatId}:`, error);
      return { success: false, message: 'Error al obtener mensajes por fecha.' };
    }
  });

  ipcMain.handle('chats:delete', async (_event, chatId) => {
    try {
      if (!_chatService) throw new Error('Servicios no inicializados.');
      return await _chatService.deleteChat(chatId);
    } catch (error) {
      console.error(`Error en IPC chats:delete para chatId ${chatId}:`, error);
      return { success: false, message: 'Error interno al eliminar el chat.' };
    }
  });

  ipcMain.handle('files:copy-to', async (_event, relativePath, suggestedFilename) => {
    try {
      if (!_chatService) {
        return { success: false, message: 'Servicios no inicializados. Inicie sesión primero.' };
      }

      const sourcePath = getSafeAbsolutePath(relativePath);
      if (!sourcePath) {
        return { success: false, message: 'Acceso a la ruta denegado.' };
      }

      // CORRECCIÓN: La función clipboard.writeFiles() es exclusiva de macOS.
      // Para asegurar la compatibilidad con Windows y Linux, volvemos a usar
      // el diálogo "Guardar como...", que es un comportamiento robusto y multiplataforma.
      const { canceled, filePath: destPath } = await dialog.showSaveDialog({
        title: 'Guardar archivo como...',
        defaultPath: suggestedFilename
      });

      if (canceled || !destPath) {
        return { success: false, message: 'Copia cancelada por el usuario.' };
      }

      await fsp.copyFile(sourcePath, destPath);
      return { success: true, message: `"${suggestedFilename}" guardado con éxito.` };
    } catch (error) {
      console.error('Error en IPC files:copy-to:', error);
      return { success: false, message: 'Error al guardar el archivo.' };
    }
  });

  ipcMain.handle('files:read-binary', async (_event, relativePath) => {
    try {
      const sourcePath = getSafeAbsolutePath(relativePath);
      if (!sourcePath) {
        return { success: false, message: 'Acceso a la ruta denegado.' };
      }

      const data = await fsp.readFile(sourcePath);
      // Convert Node.js Buffer to ArrayBuffer
      const arrayBuffer = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
      return { success: true, data: arrayBuffer };
    } catch (error) {
      console.error('Error en IPC files:read-binary:', error);
      return { success: false, message: 'Error al leer el archivo.' };
    }
  });

  ipcMain.handle('export:chat', async (_event, chatId) => {
    try {
      if (!_exportService) throw new Error('Servicios no inicializados.');
      return await _exportService.exportChatToZip(chatId);
    } catch (error) {
      console.error(`Error en IPC export:chat para chatId ${chatId}:`, error);
      return { success: false, message: 'Error al exportar el chat.' };
    }
  });

  ipcMain.handle('dialog:open-folder', async () => {
    // CORRECCIÓN: En Windows/Linux, no se pueden seleccionar archivos y carpetas a la vez.
    // Se prioriza la selección de archivos .zip para la importación individual.
    // El usuario puede importar una carpeta descomprimida si la comprime primero.
    const { canceled, filePaths } = await dialog.showOpenDialog({
        title: 'Seleccionar Chat (.zip)',
        properties: ['openFile'],
        filters: [{ name: 'Chats', extensions: ['zip'] }]
    });
    return !canceled && filePaths.length > 0 ? filePaths[0] : null;
  });

  ipcMain.handle('dialog:open-folders', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
        title: 'Seleccionar Chats Comprimidos (.zip)',
        properties: ['openFile', 'multiSelections'], // Permitir seleccionar múltiples archivos
        filters: [{ name: 'Chats', extensions: ['zip'] }]
    });
    // Devuelve un array de rutas de archivos, o un array vacío si se cancela.
    return !canceled ? filePaths : [];
  });

  ipcMain.handle('import:chats-batch', async (event, sourcePaths) => {
    if (!_importService) throw new Error('Servicios no inicializados.');
    // Si el usuario cancela, sourcePaths será un array vacío.
    if (!sourcePaths || sourcePaths.length === 0) {
        return { success: true, results: [] }; // No se seleccionaron archivos
    }

    const importResults = [];
    const failedImports = [];
    // Itera sobre el array de rutas de archivos seleccionados
    for (let i = 0; i < sourcePaths.length; i++) {
      const sourcePath = sourcePaths[i];
      const chatName = path.basename(sourcePath, path.extname(sourcePath));

      event.sender.send('batch-import-progress', {
        type: 'progress',
        message: `(${i + 1}/${sourcePaths.length}) Procesando "${chatName}"...`
      });

      try {
        const result = await _importService.importFromPath(sourcePath);
        if (result.success) {
          importResults.push({ path: sourcePath, status: 'success', chatName: chatName });
        } else {
          failedImports.push({ path: sourcePath, status: 'failed', chatName: chatName, reason: result.message });
        }
      } catch (error) {
        console.error(`Error al procesar la ruta ${sourcePath}:`, error);
        failedImports.push({ path: sourcePath, status: 'failed', chatName: chatName, reason: error.message });
      }
    }

    if (failedImports.length > 0) {
      event.sender.send('batch-import-progress', {
        type: 'complete',
        success: false,
        message: `Importación por lotes finalizada con ${failedImports.length} errores.`,
        failedImports: failedImports
      });
    } else {
      event.sender.send('batch-import-progress', {
        type: 'complete',
        success: true,
        message: 'Importación por lotes completada con éxito.'
      });
    }

    return { success: true, results: importResults };
  });

  // MEJORA DE SEGURIDAD: Manejador seguro para abrir archivos.
  // Reemplaza la versión insegura anterior.
  ipcMain.handle('shell:open-path', (_event, relativePath) => {
    // PASO 1: No confiar en la ruta del renderer. Pasarla por el "guardia de seguridad".
    const absolutePath = getSafeAbsolutePath(relativePath);

    // PASO 2: Si el guardia devuelve null, la ruta es insegura. Bloquear la operación.
    if (!absolutePath) {
      // La función auxiliar `getSafeAbsolutePath` ya registra la advertencia.
      return;
    }

    // PASO 3: Solo si la ruta es segura, proceder a abrirla.
    shell.openPath(absolutePath).catch(err => {
      console.error(`Error al intentar abrir la ruta: ${absolutePath}`, err);
    });
  });

  ipcMain.handle('auth:get-last-username', async () => {
    try {
      const username = await keytar.getPassword('whatsapp-viewer-last-username', 'lastUser');
      return { success: true, data: username };
    } catch (error) {
      console.error('IPC: Error al obtener el último nombre de usuario:', error);
      return { success: false, message: 'Error al obtener el último nombre de usuario.' };
    }
  });

  ipcMain.handle('auth:set-last-username', async (_event, username) => {
    try {
      await keytar.setPassword('whatsapp-viewer-last-username', 'lastUser', username);
      return { success: true };
    } catch (error) {
      console.error('IPC: Error al guardar el último nombre de usuario:', error);
      return { success: false, message: 'Error al guardar el último nombre de usuario.' };
    }
  });

  ipcMain.handle('settings:get', async (_event, key) => {
    try {
      if (!_settingsService) throw new Error('Servicios no inicializados.');
      const value = await _settingsService.getSetting(key);
      return { success: true, data: value };
    } catch (error) {
      console.error(`IPC: Error en settings:get para la clave ${key}:`, error);
      return { success: false, message: 'Error al obtener la configuración.' };
    }
  });

  ipcMain.handle('settings:set', (_event, key, value) => {
    try {
      if (!_settingsService) throw new Error('Servicios no inicializados.');
      _settingsService.setSetting(key, value);
      return { success: true };
    } catch (error) {
      console.error(`Error en IPC settings:set para la clave ${key}:`, error);
      return { success: false, message: 'Error al guardar la configuración.' };
    }
  });
}

module.exports = { setupIpcHandlers, performLogin };