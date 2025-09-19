/**
 * Módulo para gestionar la lista de chats en la barra lateral.
 */
import { showToast } from './uiHelpers.js';

const CHATS_PER_LOAD = 20;
const CHAT_ITEM_HEIGHT = 78;

let renderedChatCount = 0;

export function initChatList(state, elements, callbacks) {
  const { chatListUL, chatSearchInput } = elements;

  async function loadAndDisplayChats() {
    const loadingDiv = document.createElement('div');
    loadingDiv.className = 'loading-overlay';
    loadingDiv.innerHTML = '<div class="loading-spinner"></div><span class="loading-text">Cargando chats...</span>';
    chatListUL.parentNode.insertBefore(loadingDiv, chatListUL);

    try {
      const result = await window.api.getChatList();

      chatListUL.innerHTML = '';
      state.allChats = [];
      renderedChatCount = 0;

      if (result.success && result.data.length > 0) {
        state.allChats = result.data;
        renderMoreChats();
      } else if (!result.success) {
        showToast(result.message, 'error');
      }
    } catch (error) {
      console.error('Error loading chats:', error);
      showToast('Error al cargar los chats', 'error');
    } finally {
      if (loadingDiv.parentNode) {
        loadingDiv.parentNode.removeChild(loadingDiv);
      }
    }
  }

  function renderMoreChats() {
    const fragment = document.createDocumentFragment();
    const startIndex = renderedChatCount;
    const endIndex = Math.min(state.allChats.length, renderedChatCount + CHATS_PER_LOAD);

    for (let i = startIndex; i < endIndex; i++) {
      const chat = state.allChats[i];
      const li = createChatItem(chat);
      fragment.appendChild(li);
    }

    chatListUL.appendChild(fragment);
    renderedChatCount = endIndex;
  }

  function createChatItem(chat) {
    const li = document.createElement('li');
    li.dataset.chatId = chat._id;
    li.dataset.chatName = chat.name;

    const avatar = document.createElement('div');
    avatar.className = 'chat-avatar';
    const initials = chat.name.split(' ').map(word => word.charAt(0)).join('').toUpperCase().slice(0, 2);
    avatar.textContent = initials;

    const chatInfo = document.createElement('div');
    chatInfo.className = 'chat-info';

    const chatName = document.createElement('div');
    chatName.className = 'chat-name';
    chatName.textContent = chat.name;

    const chatPreview = document.createElement('div');
    chatPreview.className = 'chat-preview';
    const prefix = chat.last_message_sender ? `${chat.last_message_sender}: ` : '';
    const text = `${prefix}${chat.last_message_text || 'Archivo adjunto'}`;
    chatPreview.textContent = text.length > 50 ? text.substring(0, 50) + '...' : text;

    const chatTime = document.createElement('div');
    chatTime.className = 'chat-time';
    if (chat.last_message_time) {
      const date = new Date(chat.last_message_time * 1000);
      const now = new Date();
      const diff = now - date;
      const days = Math.floor(diff / (1000 * 60 * 60 * 24));

      if (days === 0) {
        chatTime.textContent = date.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
      } else if (days === 1) {
        chatTime.textContent = 'Ayer';
      } else if (days < 7) {
        chatTime.textContent = date.toLocaleDateString([], {weekday: 'short'});
      } else {
        chatTime.textContent = date.toLocaleDateString([], {month: 'short', day: 'numeric'});
      }
    }

    chatInfo.appendChild(chatName);
    chatInfo.appendChild(chatPreview);

    li.appendChild(avatar);
    li.appendChild(chatInfo);
    li.appendChild(chatTime);

    return li;
  }

  chatListUL.addEventListener('scroll', () => {
    if (chatListUL.scrollTop + chatListUL.clientHeight >= chatListUL.scrollHeight - CHAT_ITEM_HEIGHT * 2) {
      if (renderedChatCount < state.allChats.length) {
        renderMoreChats();
      }
    }
  });

  chatListUL.addEventListener('click', (event) => {
    const chatItem = event.target.closest('li');
    if (chatItem) {
      const chatId = chatItem.dataset.chatId;
      const chatName = chatItem.dataset.chatName;

      if (chatId === state.currentChatId) return;

      document.querySelectorAll('#chat-list li').forEach(li => li.classList.remove('active'));
      chatItem.classList.add('active');

      if (callbacks.onChatSelected) {
        callbacks.onChatSelected(chatId, chatName);
      }
    }
  });

  let contextMenu = null;

  chatListUL.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    const chatItem = event.target.closest('li');
    if (chatItem) {
      const chatId = chatItem.dataset.chatId;
      const chatName = chatItem.dataset.chatName;

      if (contextMenu) {
        contextMenu.remove();
      }

      contextMenu = document.createElement('div');
      contextMenu.className = 'context-menu';
      contextMenu.innerHTML = `<div class="context-menu-item delete-chat">🗑️ Eliminar conversación</div>`;

      contextMenu.style.position = 'fixed';
      contextMenu.style.left = `${event.clientX}px`;
      contextMenu.style.top = `${event.clientY}px`;
      contextMenu.style.zIndex = '1001';

      document.body.appendChild(contextMenu);

      const deleteItem = contextMenu.querySelector('.delete-chat');
      deleteItem.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (confirm(`¿Estás seguro de que quieres eliminar "${chatName}"? Esta acción es permanente.`)) {
          try {
            const result = await window.api.deleteChat(chatId);
            if (result.success) {
              chatItem.remove();
              if (state.currentChatId === chatId) {
                state.currentChatId = null;
                callbacks.onChatClosed();
              }
              showToast('Conversación eliminada');
            } else {
              showToast(result.message || 'Error al eliminar', 'error');
            }
          } catch (error) {
            console.error('Error deleting chat:', error);
            showToast('Error al eliminar la conversación', 'error');
          }
        }
        if (contextMenu) {
          contextMenu.remove();
          contextMenu = null;
        }
      });
    }
  });

  document.addEventListener('click', (event) => {
    if (contextMenu && !contextMenu.contains(event.target)) {
      contextMenu.remove();
      contextMenu = null;
    }
  });

  chatSearchInput.addEventListener('input', (e) => {
    const searchTerm = e.target.value.toLowerCase();
    const allChatItems = chatListUL.querySelectorAll('li');
    allChatItems.forEach(item => {
      const chatName = item.dataset.chatName.toLowerCase();
      if (chatName.includes(searchTerm)) {
        item.style.display = '';
      } else {
        item.style.display = 'none';
      }
    });
  });

  return { loadAndDisplayChats };
}