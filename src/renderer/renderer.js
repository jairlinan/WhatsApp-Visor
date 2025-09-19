import { initAuth } from './js/auth.js';
import { initChatList } from './js/chatList.js';
import { initMessageView } from './js/messageView.js';
import { initImport } from './js/import.js';
import { initExport } from './js/export.js';


document.addEventListener('DOMContentLoaded', () => {
  // 1. Estado compartido de la aplicación
  const state = {
    loggedInUser: null,
    currentChatId: null,
    allChats: [],
    shortcuts: {
      searchInChat: 'Control+F',
      searchChatList: 'Control+K',
    },
  };

  // 2. Colección centralizada de elementos del DOM
  const elements = {
    // Auth
    authContainer: document.getElementById('auth-container'),
    mainApp: document.getElementById('main-app'),
    loginView: document.getElementById('login-view'),
    registerView: document.getElementById('register-view'),
    showRegisterLink: document.getElementById('show-register'),
    showLoginLink: document.getElementById('show-login'),
    registerForm: document.getElementById('register-form'),
    // Nuevos campos de registro
    registerNameInput: document.getElementById('register-name'),
    registerLastnameInput: document.getElementById('register-lastname'),
    registerUsernameInput: document.getElementById('register-username'),
    registerPasswordInput: document.getElementById('register-password'),
    // Fin nuevos campos de registro
    loginForm: document.getElementById('login-form'),
    messageArea: document.getElementById('message-area'),
    rememberMeCheckbox: document.getElementById('remember-me'),

    // Import
    importButton: document.getElementById('import-chat-button'),
    importStatus: document.getElementById('import-status'),
    importChatsBatchButton: document.getElementById('import-chats-batch-button'),
    // Batch Import UI
    batchImportProgressArea: document.getElementById('batch-import-progress-area'),
    batchImportList: document.getElementById('batch-import-list'),
    batchImportSummary: document.getElementById('batch-import-summary'),

    // Chat List
    chatListUL: document.getElementById('chat-list'),
    chatSearchInput: document.getElementById('chat-search-input'),

    // Message View
    chatViewHeader: document.getElementById('chat-view-header'),
    chatNameHeader: document.getElementById('chat-name-header'),
    messagesContainer: document.getElementById('messages-container'),
    messageSearchInput: document.getElementById('message-search-input'),
    dateFilterInput: document.getElementById('date-filter-input'),
    clearDateFilterBtn: document.getElementById('clear-date-filter'),

    // File Browser Modal
    fileBrowserModal: document.getElementById('file-browser-modal'),
    closeFileBrowserModal: document.getElementById('close-file-browser-modal'),
    fileBrowserChatName: document.getElementById('file-browser-chat-name'),
    fileTypeNav: document.getElementById('file-type-nav'),
    fileSearchInput: document.getElementById('file-search-input'),
    fileListContainer: document.getElementById('file-list-container'),
    
    // Export
    exportChatButton: document.getElementById('export-chat-button'),

    // Settings Modal (removed)
  };

  // 3. Callbacks para comunicación entre módulos
  const callbacks = {
    onLoginSuccess: null,
    onChatSelected: null,
    onChatImported: null,
    onChatClosed: null,
  };

  // 4. Inicialización de los módulos
  initAuth(state, elements, callbacks);
  const chatList = initChatList(state, elements, callbacks);
  const messageView = initMessageView(state, elements, callbacks);
  initImport(state, elements, callbacks);
  initExport(state, elements);

  // Función para cargar y aplicar configuraciones
  async function loadAndApplySettings() {
    const result = await window.api.getSetting('shortcuts');
    if (result.success && result.data) {
      try {
        const savedShortcuts = JSON.parse(result.data);
        // Fusionar con los defaults para no perder atajos si se añaden nuevos
        state.shortcuts = { ...state.shortcuts, ...savedShortcuts };
        console.log('Atajos personalizados cargados:', state.shortcuts);
      } catch (e) {
        console.error('Error al parsear los atajos guardados:', e);
      }
    }
  }

  // 5. Conexión de los callbacks para que los módulos interactúen
  callbacks.onLoginSuccess = async (username) => {
    state.loggedInUser = username;
    elements.authContainer.classList.add('hidden');
    elements.mainApp.classList.remove('hidden');

    // Cargar configuraciones y luego los chats
    await loadAndApplySettings();
    chatList.loadAndDisplayChats();
  };

  callbacks.onChatSelected = (chatId, chatName) => {
    state.currentChatId = chatId;
    messageView.displayMessagesForChat(chatName);
  };

  callbacks.onChatClosed = () => {
    state.currentChatId = null;
    messageView.clearView();
  };

  callbacks.onChatImported = () => {
    chatList.loadAndDisplayChats();
  };

  // Helper para parsear la combinación de teclas de un string
  function parseShortcut(shortcutString) {
    const parts = shortcutString.split('+').map(p => p.trim().toLowerCase());
    const key = parts.pop();
    const modifiers = {
      ctrl: parts.includes('control') || parts.includes('ctrl'),
      alt: parts.includes('alt'),
      shift: parts.includes('shift'),
      meta: parts.includes('meta') || parts.includes('cmd'),
    };
    return { key, ...modifiers };
  }

  // Helper para comprobar si un evento coincide con un atajo
  function eventMatchesShortcut(event, shortcutString) {
    const shortcut = parseShortcut(shortcutString);
    return event.key.toLowerCase() === shortcut.key &&
           event.ctrlKey === shortcut.ctrl &&
           event.altKey === shortcut.alt &&
           event.shiftKey === shortcut.shift &&
           event.metaKey === shortcut.meta;
  }

  // 6. Atajos de teclado y mejoras de UI
  document.addEventListener('keydown', (event) => {
    if (eventMatchesShortcut(event, state.shortcuts.searchInChat)) {
      event.preventDefault();
      if (!elements.mainApp.classList.contains('hidden') && state.currentChatId) {
        elements.messageSearchInput.focus();
      }
    }

    if (eventMatchesShortcut(event, state.shortcuts.searchChatList)) {
      event.preventDefault();
      if (!elements.mainApp.classList.contains('hidden')) {
        elements.chatSearchInput.focus();
      }
    }
  });

  

});