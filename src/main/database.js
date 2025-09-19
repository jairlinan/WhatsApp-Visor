const path = require('path');
const { app } = require('electron');
const Datastore = require('nedb'); // Importar nedb

// Rutas para los archivos de la base de datos
const userDataPath = app.getPath('userData');
const dbFolder = path.join(userDataPath, 'nedb_data'); // Carpeta para los archivos nedb

// Instancias de las colecciones
let usersDb;
let chatsDb;
let messagesDb;
let attachmentsDb;
let settingsDb;

function initializeDatabase() { // Ya no necesita encryptionKey aquí
    console.log('DB: initializeDatabase llamado.');
    if (usersDb) { // Verificar si ya están inicializadas las colecciones
        console.log('DB: Las colecciones de la base de datos ya están inicializadas.');
        return;
    }

    // Asegurarse de que la carpeta exista
    if (!require('fs').existsSync(dbFolder)) {
        require('fs').mkdirSync(dbFolder, { recursive: true });
    }

    console.log(`DB: Inicializando colecciones nedb en: ${dbFolder}`);

    // Inicializar cada colección
    usersDb = new Datastore({ filename: path.join(dbFolder, 'users.db'), autoload: true });
    chatsDb = new Datastore({ filename: path.join(dbFolder, 'chats.db'), autoload: true });
    messagesDb = new Datastore({ filename: path.join(dbFolder, 'messages.db'), autoload: true });
    attachmentsDb = new Datastore({ filename: path.join(dbFolder, 'attachments.db'), autoload: true });
    settingsDb = new Datastore({ filename: path.join(dbFolder, 'settings.db'), autoload: true });

    // Crear índices únicos para campos que lo requieran (ej. username)
    usersDb.ensureIndex({ fieldName: 'username', unique: true }, function (err) {
        if (err) console.error('DB: Error al crear índice para username:', err);
    });
    chatsDb.ensureIndex({ fieldName: 'folder_path', unique: true }, function (err) {
        if (err) console.error('DB: Error al crear índice para folder_path:', err);
    });

    // --- MEJORA DE RENDIMIENTO: Índices para la colección de mensajes ---
    messagesDb.ensureIndex({ fieldName: 'chat_id' }, (err) => {
        if (err) console.error('DB: Error al crear índice para messages.chat_id:', err);
    });
    messagesDb.ensureIndex({ fieldName: 'timestamp' }, (err) => {
        if (err) console.error('DB: Error al crear índice para messages.timestamp:', err);
    });
    // Índice para acelerar las búsquedas de texto.
    messagesDb.ensureIndex({ fieldName: 'text' }, (err) => {
        if (err) console.error('DB: Error al crear índice para messages.text:', err);
    });

    console.log('DB: Colecciones nedb inicializadas y índices asegurados.');
}

function getDb() {
    if (!usersDb) { // Si alguna colección no está inicializada, lanzar error
        throw new Error('La base de datos no ha sido inicializada. Llama a initializeDatabase() primero.');
    }
    // Devolver un objeto con todas las colecciones
    return {
        users: usersDb,
        chats: chatsDb,
        messages: messagesDb,
        attachments: attachmentsDb,
        settings: settingsDb
    };
}

module.exports = {
    initializeDatabase,
    getDb
};