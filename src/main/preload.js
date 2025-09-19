const { contextBridge, ipcRenderer } = require('electron');

// Exponer de forma segura los métodos del backend al frontend
contextBridge.exposeInMainWorld('api', {
  // Auth
  registerUser: (name, lastname, username, password) => ipcRenderer.invoke('auth:register', name, lastname, username, password),
  loginUser: (credentials) => ipcRenderer.invoke('auth:login', credentials),
  getLastUsername: () => ipcRenderer.invoke('auth:get-last-username'),
  setLastUsername: (username) => ipcRenderer.invoke('auth:set-last-username', username),

  // Dialogs
  selectFolder: () => ipcRenderer.invoke('dialog:open-folder'),

  // Import
  importChat: (folderPath) => ipcRenderer.invoke('import:chat', folderPath),
  selectFoldersForBatchImport: () => ipcRenderer.invoke('dialog:open-folders'),
  importChatsBatch: (folderPaths) => ipcRenderer.invoke('import:chats-batch', folderPaths),

  // Chats
  getChatList: () => ipcRenderer.invoke('chats:get-list'),
  getChatMessages: (chatId, options) => ipcRenderer.invoke('chats:get-messages', chatId, options),
  getChatFiles: (chatId) => ipcRenderer.invoke('chats:get-files', chatId),
  searchMessagesInChat: (chatId, searchTerm) => ipcRenderer.invoke('chats:search-messages', chatId, searchTerm),
  getMessagesByDate: (chatId, startDate, endDate) => ipcRenderer.invoke('chats:get-messages-by-date', chatId, startDate, endDate),
  deleteChat: (chatId) => ipcRenderer.invoke('chats:delete', chatId),

  // Export
  exportChat: (chatId) => ipcRenderer.invoke('export:chat', chatId),

  // Shell
  openPath: (filePath) => ipcRenderer.invoke('shell:open-path', filePath),

  // Files
  readFileBinary: (relativePath) => ipcRenderer.invoke('files:read-binary', relativePath),
  copyFileTo: (relativePath, originalFilename) => ipcRenderer.invoke('files:copy-to', relativePath, originalFilename),

  // Settings
  getSetting: (key) => ipcRenderer.invoke('settings:get', key),
  setSetting: (key, value) => ipcRenderer.invoke('settings:set', key, value),

  // Listeners (Main -> Renderer)
  // Permite al renderer escuchar eventos enviados desde el proceso principal de forma segura.
  onBatchImportProgress: (callback) => ipcRenderer.on('batch-import-progress', (event, ...args) => callback(...args)),
});