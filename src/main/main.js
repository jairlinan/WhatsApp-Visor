const { app, BrowserWindow, protocol, ipcMain, shell } = require('electron');
const path = require('node:path');

// 1. Corregir rutas de importación y obtener las funciones necesarias.
const { setupIpcHandlers } = require('./ipcHandlers');
const { initializeDatabase, getDb } = require('./database');

function createWindow() {
  const mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true, // MEJORA DE SEGURIDAD: Habilita el sandbox del renderer.
    },
    show: false // Ocultar la ventana hasta que esté lista para mostrarse maximizada
  });

  mainWindow.setMenu(null); // Oculta la barra de menú de la aplicación

  // Maximizar la ventana después de que esté lista
  mainWindow.once('ready-to-show', () => {
    mainWindow.maximize();
    mainWindow.show();
  });

  // Carga el index.html. Asumimos que este archivo contiene la lógica
  // para mostrar la pantalla de login y, tras el éxito, la app principal.
  mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));


  //mainWindow.webContents.openDevTools();
}

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { secure: true, standard: true, stream: true } }
]);

app.whenReady().then(() => {
  protocol.registerFileProtocol('app', (request, callback) => {
    try {
      // 1. Extraer la parte de la ruta de la URL y decodificarla.
      // Ejemplo: 'app://../../../Desktop/appWhatsApp/filesWhatsApp/Chat%20de%20.../audio.opus'
      // se convierte en: '../../../Desktop/appWhatsApp/filesWhatsApp/Chat de .../audio.opus'
      const relativePath = decodeURI(request.url.slice('app://'.length));

      // 2. Resolver la ruta relativa desde el directorio `userData` para obtener la ruta absoluta.
      // `path.resolve` es más seguro y robusto para manejar segmentos como '..'
      const absolutePath = path.resolve(app.getPath('userData'), relativePath);

      // 3. Servir el archivo.
      callback({ path: absolutePath });
    } catch (error) {
      console.error(`[Protocol Handler] Error processing request ${request.url}:`, error);
      callback({ error: -2 }); // net::FAILED
    }
  });

  // Pasar las funciones de la base de datos a los manejadores IPC.
  // La base de datos NO se inicializa aquí, sino cuando el usuario intenta
  // registrarse o iniciar sesión, con la clave que proporciona.
  setupIpcHandlers({ initializeDatabase, getDb });

  createWindow();

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});