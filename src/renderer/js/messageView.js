import { convertFileSrc, showToast } from './uiHelpers.js';

/**
 * Resalta un término de búsqueda dentro de un texto, devolviendo un DocumentFragment.
 * @param {string} text El texto en el que buscar.
 * @param {string} searchTerm El término a resaltar.
 * @returns {DocumentFragment}
 */
function highlightText(text, searchTerm) {
  const fragment = document.createDocumentFragment();
  if (!searchTerm || !text) {
    fragment.appendChild(document.createTextNode(text || ''));
    return fragment;
  }
  
  // Split the search term into individual words and escape them for regex
  const searchWords = searchTerm.trim().split(/\s+/).filter(word => word.length > 0);

  if (searchWords.length === 0) {
    fragment.appendChild(document.createTextNode(text));
    return fragment;
  }

  // Create a single regex to match any of the search words, case-insensitive
  // Example: for "hello world", regex will be `(hello|world)`
  const combinedWordRegex = new RegExp(`(${searchWords.map(word => word.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&')).join('|')})`, 'gi');

  const parts = text.split(combinedWordRegex);

  // ANÁLISIS DE CÓDIGO: Se simplifica la lógica de resaltado.
  // El método split() con un grupo de captura en el regex intercala las coincidencias
  // y los textos intermedios. Las coincidencias siempre estarán en los índices impares.
  parts.forEach((part, index) => {
    if (part) { // Ignorar strings vacíos
      if (index % 2 === 1) { // Es una coincidencia (índice impar)
      const mark = document.createElement('mark');
      mark.textContent = part;
      fragment.appendChild(mark);
      } else {
        fragment.appendChild(document.createTextNode(part));
      }
    }
  });
  return fragment;
}

/**
 * Retrasa la ejecución de una función hasta que el usuario deja de invocarla por un tiempo determinado.
 * @param {Function} func La función a ejecutar.
 * @param {number} wait El tiempo de espera en milisegundos.
 */
function debounce(func, wait) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}
/**
 * Módulo para gestionar la vista de mensajes de un chat.
 */

let oldestTimestamp = null;
let isLoadingMessages = false;
let currentChatName = null; // Variable para almacenar el nombre del chat actual

export function initMessageView(state, elements, callbacks) {
  const {
    messagesContainer,
    chatViewHeader,
    chatNameHeader,
    messageSearchInput,
    dateFilterInput,
    clearDateFilterBtn,
    // New elements for file browser
    fileBrowserModal,
    closeFileBrowserModal,
    fileBrowserChatName,
    fileTypeNav,
    fileSearchInput,
    fileListContainer,
  } = elements;

  // --- MEJORA DE RENDIMIENTO: IntersectionObserver para Lazy Loading ---
  const mediaObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const bubble = entry.target;
        const mediaElements = bubble.querySelectorAll('img[data-src], video[data-src], audio[data-src]');
        mediaElements.forEach(media => {
          if (media.dataset.src) {
            media.src = media.dataset.src;
            media.removeAttribute('data-src');
            if (media.tagName === 'VIDEO' || media.tagName === 'AUDIO') media.load();
          }
        });
        observer.unobserve(bubble); // Dejar de observar una vez cargado
      }
    });
  }, { root: messagesContainer, rootMargin: '300px 0px' }); // Pre-cargar 300px antes de que sea visible

  async function displayMessagesForChat(chatName) {
    currentChatName = chatName; // Almacenar el nombre del chat actual
    isLoadingMessages = true;
    oldestTimestamp = null;

    messagesContainer.innerHTML = '<p class="welcome-message">Cargando mensajes...</p>';
    chatNameHeader.textContent = chatName;
    messageSearchInput.value = '';
    dateFilterInput.value = '';
    clearDateFilterBtn.style.display = 'none';
    chatViewHeader.classList.remove('hidden'); // Asegurarse de que el header sea visible

    try {
      const result = await window.api.getChatMessages(state.currentChatId, {});

      if (result.success) {
        const messages = result.data;
        renderMessages(messages, { prepend: false });
        if (messages.length > 0) {
          oldestTimestamp = messages[0].timestamp;
        }
      } else {
        messagesContainer.innerHTML = `<p class="welcome-message" style="color: red;">${result.message}</p>`;
      }
    } catch (error) {
      console.error('Error loading messages:', error);
      messagesContainer.innerHTML = '<p class="welcome-message" style="color: red;">Error al cargar los mensajes</p>';
    } finally {
      isLoadingMessages = false;
    }
  }

  function clearView() {
    messagesContainer.innerHTML = '<p class="welcome-message">Selecciona un chat para ver la conversación.</p>';
    chatNameHeader.textContent = '';
    chatViewHeader.classList.add('hidden');
    allFiles = null; // Limpiar caché de archivos
  }

  function formatDateSeparator(date) {
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    const dateStr = date.toLocaleDateString();
    const todayStr = today.toLocaleDateString();
    const yesterdayStr = yesterday.toLocaleDateString();

    if (dateStr === todayStr) {
        return 'Hoy';
    }
    if (dateStr === yesterdayStr) {
        return 'Ayer';
    }
    return date.toLocaleDateString('es-ES', {
        weekday: 'long',
        day: 'numeric',
        month: 'long'
    });
  }

  function renderMessages(messages, { prepend = false, searchTerm = null } = {}) {
    //console.log('renderMessages: Mensajes recibidos para renderizar:', messages);
    if (!prepend) {
      messagesContainer.innerHTML = '';
    }

    if (messages.length === 0 && !prepend) {
      messagesContainer.innerHTML = '<p class="welcome-message">No se encontraron mensajes.</p>';
      return;
    }

    const fragment = document.createDocumentFragment();
    let lastDateStr = null;

    if (prepend && messagesContainer.firstChild) {
        const firstBubble = messagesContainer.querySelector('.message-bubble[data-timestamp]');
        if (firstBubble) {
            lastDateStr = new Date(parseInt(firstBubble.dataset.timestamp) * 1000).toLocaleDateString();
        }
    }

    messages.forEach(msg => {
      //console.log('renderMessages: Procesando mensaje:', msg);
      const messageDate = new Date(msg.timestamp * 1000);
      const messageDateStr = messageDate.toLocaleDateString();

      if (messageDateStr !== lastDateStr) {
        const dateSeparator = document.createElement('div');
        dateSeparator.className = 'date-separator';
        dateSeparator.textContent = formatDateSeparator(messageDate);
        fragment.appendChild(dateSeparator);
        lastDateStr = messageDateStr;
      }

      const bubble = createMessageBubble(msg, searchTerm);
      //console.log('renderMessages: Burbuja creada:', bubble);
      fragment.appendChild(bubble);
    });

    if (prepend) {
      const firstChild = messagesContainer.firstChild;
      messagesContainer.prepend(fragment);
      if (firstChild) {
        const firstSep = messagesContainer.querySelector('.date-separator');
        if (firstSep && firstSep.nextElementSibling && firstSep.nextElementSibling.classList.contains('date-separator')) {
            if (firstSep.textContent === firstSep.nextElementSibling.textContent) {
                firstSep.remove();
            }
        }
      }
    } else {
      messagesContainer.appendChild(fragment);
      messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }
  }

  /**
   * Processes text content to detect and render YouTube links with previews
   * @param {string} text - The message text
   * @returns {DocumentFragment} - Processed content with YouTube previews
   */
  function processYouTubeLinks(text, searchTerm = null) {
    const fragment = document.createDocumentFragment();
    const youtubeRegex = /(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/gi;

    let lastIndex = 0;
    let match;

    while ((match = youtubeRegex.exec(text)) !== null) {
      // Add text before the link
      if (match.index > lastIndex) {
        const textSlice = text.slice(lastIndex, match.index);
        fragment.appendChild(highlightText(textSlice, searchTerm));
      }

      // Create YouTube preview
      const videoId = match[1];
      const youtubePreview = createYouTubePreview(videoId, match[0]);
      fragment.appendChild(youtubePreview);

      lastIndex = match.index + match[0].length;
    }

    // Add remaining text
    if (lastIndex < text.length) {
      const textSlice = text.slice(lastIndex);
      fragment.appendChild(highlightText(textSlice, searchTerm));
    }

    // If no YouTube links found, just return the text
    if (fragment.children.length === 0) {
      fragment.appendChild(highlightText(text, searchTerm));
    }

    return fragment;
  }

  /**
   * Creates a YouTube video preview component
   * @param {string} videoId - YouTube video ID
   * @param {string} url - Original URL
   * @returns {HTMLElement} - YouTube preview element
   */
  function createYouTubePreview(videoId, url) {
    const previewContainer = document.createElement('div');
    previewContainer.className = 'youtube-preview';
    previewContainer.dataset.action = 'play-youtube';
    previewContainer.dataset.videoId = videoId;

    // Thumbnail
    const thumbnail = document.createElement('img'); // No usamos lazy-load para thumbs de YT ya que son externos y ligeros
    thumbnail.src = `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`;
    thumbnail.alt = 'YouTube Video';
    thumbnail.className = 'youtube-thumbnail';
    thumbnail.addEventListener('error', () => {
      // Fallback to lower quality thumbnail
      thumbnail.src = `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
    });

    // Play button overlay
    const playButton = document.createElement('div');
    playButton.className = 'youtube-play-button';
    playButton.innerHTML = `
      <svg viewBox="0 0 24 24" width="48" height="48">
        <path fill="white" d="M8 5v14l11-7z"/>
      </svg>
    `;

    previewContainer.appendChild(thumbnail);
    previewContainer.appendChild(playButton);

    return previewContainer;
  }

  /**
   * Shows YouTube player in a modal
   * @param {string} videoId - YouTube video ID
   * @param {string} url - Original URL
   */
  function showYouTubePlayer(videoId, url) {
    // Remove existing modal if any
    const existingModal = document.getElementById('youtube-modal');
    if (existingModal) {
      existingModal.remove();
    }

    // Create modal
    const modal = document.createElement('div');
    modal.id = 'youtube-modal';
    modal.className = 'youtube-modal-overlay';
    modal.innerHTML = `
      <div class="youtube-modal">
        <div class="youtube-modal-header">
          <span>YouTube Video</span>
          <button class="youtube-modal-close">&times;</button>
        </div>
        <div class="youtube-modal-body">
          <div class="youtube-player-container">
            <iframe
              width="560"
              height="315"
              src="https://www.youtube.com/embed/${videoId}?autoplay=1"
              frameborder="0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowfullscreen>
            </iframe>
          </div>
        </div>
      </div>
    `;

    // Close modal functionality
    const closeBtn = modal.querySelector('.youtube-modal-close');
    closeBtn.addEventListener('click', () => {
      modal.remove();
    });

    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        modal.remove();
      }
    });

    document.body.appendChild(modal);
  }

  function createMessageBubble(msg, searchTerm = null) {
    const bubble = document.createElement('div');
    bubble.id = `message-${msg._id}`;
    bubble.classList.add('message-bubble');
    bubble.dataset.timestamp = msg.timestamp;
    
    if (msg.message_type === 'system') {
      bubble.classList.add('system');
      bubble.textContent = msg.text;
      return bubble;
    }

    const isSent = currentChatName && msg.sender !== currentChatName;
    if (isSent) {
      bubble.classList.add('sent');
    }

    // Para mensajes recibidos, crear un encabezado con nombre y hora
    if (!isSent) {
      const header = document.createElement('div');
      header.className = 'message-header';

      const senderName = document.createElement('div');
      senderName.className = 'sender-name';
      senderName.textContent = msg.sender;

      const time = document.createElement('div');
      time.className = 'message-time';
      const date = new Date(msg.timestamp * 1000);
      time.textContent = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });

      header.appendChild(senderName);
      header.appendChild(time);
      bubble.appendChild(header);
    }

    if (msg.message_type === 'media' && msg.attachment && msg.attachment.filename) {
      const mediaContainer = document.createElement('div');
      mediaContainer.className = 'media-content';
      const fileExt = msg.attachment.filename.split('.').pop().toLowerCase();

      if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(fileExt)) {
        const img = document.createElement('img');
        // --- MEJORA DE RENDIMIENTO: Lazy Loading ---
        img.dataset.src = msg.attachment.thumbnail_path ? convertFileSrc(msg.attachment.thumbnail_path) : convertFileSrc(msg.attachment.filepath);
        img.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'; // Placeholder
        img.alt = msg.attachment.filename;
        img.classList.add('media-thumbnail');
        // --- MEJORA DE RENDIMIENTO: Delegación de eventos ---
        img.dataset.action = 'open-path';
        img.dataset.filepath = msg.attachment.filepath;
        img.addEventListener('error', () => {
          if (img.dataset.src && img.dataset.src.includes('thumb')) {
            img.dataset.src = convertFileSrc(msg.attachment.filepath);
          }
        });
        mediaContainer.appendChild(img);
      } else if (['mp4', 'mov', 'avi', 'mkv', 'webm'].includes(fileExt)) {
        const video = document.createElement('video');
        video.src = convertFileSrc(msg.attachment.filepath);
        video.controls = true;
        video.preload = 'none';
        video.classList.add('media-video');
        video.style.maxWidth = '300px';
        video.style.maxHeight = '200px';
        mediaContainer.appendChild(video);
      } else if (['opus', 'ogg', 'mp3', 'wav', 'm4a'].includes(fileExt)) {
        const audio = document.createElement('audio');
        // --- MEJORA DE RENDIMIENTO: Lazy Loading ---
        audio.dataset.src = convertFileSrc(msg.attachment.filepath);
        audio.controls = true;
        audio.preload = 'none';
        mediaContainer.appendChild(audio);
      } else {
        const docLink = document.createElement('div');
        docLink.className = 'document-content';
        // --- MEJORA DE RENDIMIENTO: Delegación de eventos ---
        docLink.dataset.action = 'open-path';
        docLink.dataset.filepath = msg.attachment.filepath;
        docLink.innerHTML = `📄 <span>${msg.attachment.filename}</span>`;
        mediaContainer.appendChild(docLink);
      }
      bubble.appendChild(mediaContainer);
    }
    mediaObserver.observe(bubble); // Observar la burbuja para lazy loading

    if (msg.text) {
      const text = document.createElement('div');
      text.className = 'message-text';

      // Process text for YouTube links
      const processedContent = processYouTubeLinks(msg.text, searchTerm);
      text.appendChild(processedContent);

      bubble.appendChild(text);
    }

    // Para mensajes enviados, agregar la hora al final
    if (isSent) {
      const time = document.createElement('div');
      time.className = 'message-time';
      const date = new Date(msg.timestamp * 1000);
      time.textContent = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
      bubble.appendChild(time);
    }

    return bubble;
  }

  async function loadMoreMessages() {
    if (isLoadingMessages || !state.currentChatId || oldestTimestamp === null) return;
    isLoadingMessages = true;

    const anchorMessage = messagesContainer.firstChild;
    const anchorId = anchorMessage ? anchorMessage.id : null;

    const result = await window.api.getChatMessages(state.currentChatId, { beforeTimestamp: oldestTimestamp });

    if (result.success && result.data.length > 0) {
      const messages = result.data;
      oldestTimestamp = messages[0].timestamp;
      renderMessages(messages, { prepend: true });
      if (anchorId) {
        const anchorElement = document.getElementById(anchorId);
        if (anchorElement) {
          anchorElement.scrollIntoView({ block: 'start' });
        }
      }
    } else {
      oldestTimestamp = null;
    }
    isLoadingMessages = false;
  }

  // --- Event Listeners ---

  // --- MEJORA DE RENDIMIENTO: Delegación de eventos para clics en mensajes ---
  messagesContainer.addEventListener('click', (event) => {
    const target = event.target;

    // Clic en elementos que abren una ruta de archivo
    const fileOpener = target.closest('[data-action="open-path"]');
    if (fileOpener && fileOpener.dataset.filepath) {
      window.api.openPath(fileOpener.dataset.filepath);
      return;
    }

    // Clic en previsualizaciones de YouTube
    const youtubePreview = target.closest('[data-action="play-youtube"]');
    if (youtubePreview && youtubePreview.dataset.videoId) {
      showYouTubePlayer(youtubePreview.dataset.videoId);
      return;
    }
  });

  // --- MEJORA DE RENDIMIENTO: Búsqueda con debounce ---
  const handleMessageSearch = debounce(async (e) => {
    const searchTerm = e.target.value.trim();
    if (!state.currentChatId) return;

    if (searchTerm.length > 0) { // Cambiado de > 2 a > 0 para una búsqueda más reactiva
      messagesContainer.innerHTML = '<p class="welcome-message">Buscando...</p>';
      const result = await window.api.searchMessagesInChat(state.currentChatId, searchTerm);
      if (result.success) {
        renderMessages(result.data, { prepend: false, searchTerm });
      }
    } else if (searchTerm.length === 0) {
      // Si el campo de búsqueda está vacío, volvemos a mostrar la conversación completa.
      displayMessagesForChat(currentChatName);
    }
  }, 300);

  messageSearchInput.addEventListener('input', handleMessageSearch);

  messagesContainer.addEventListener('scroll', () => {
    if (isLoadingMessages || !state.currentChatId || oldestTimestamp === null) {
      return;
    }
    if (messagesContainer.scrollTop < 50) {
      loadMoreMessages();
    }
  });

  dateFilterInput.addEventListener('change', async (e) => {
    const dateValue = e.target.value;
    if (!dateValue || !state.currentChatId) return;

    isLoadingMessages = true;

    // --- CORRECCIÓN DE ZONA HORARIA ---
    // Se crea la fecha interpretándola en la zona horaria local del usuario.
    const localDate = new Date(`${dateValue}T00:00:00`);

    // Se establece el inicio del día (00:00:00) en la hora local.
    const startDate = new Date(localDate);
    startDate.setHours(0, 0, 0, 0);

    // Se establece el fin del día (23:59:59) en la hora local.
    const endDate = new Date(localDate);
    endDate.setHours(23, 59, 59, 999);

    const result = await window.api.getMessagesByDate(state.currentChatId, Math.floor(startDate.getTime() / 1000), Math.floor(endDate.getTime() / 1000));

    if (result.success) {
      renderMessages(result.data, { prepend: false });
      clearDateFilterBtn.style.display = 'inline-block';
    }
  });

  clearDateFilterBtn.addEventListener('click', () => {
    dateFilterInput.value = '';
    clearDateFilterBtn.style.display = 'none';
    // ANÁLISIS DE ROBUSTEZ: Se utiliza la variable de estado 'currentChatName' en lugar de
    // realizar una nueva consulta al DOM. Esto es más eficiente y evita errores si el
    // elemento del chat no se encuentra en la lista por alguna razón.
    if (currentChatName) displayMessagesForChat(currentChatName);
  });

  // --- MEJORA DE ROBUSTEZ: Usar delegación de eventos en el header ---
  // Esto asegura que los botones dentro del header funcionen incluso si se
  // añaden al DOM después de la inicialización.
  if (chatViewHeader) {
    chatViewHeader.addEventListener('click', (event) => {
      const button = event.target.closest('#open-file-browser-button');
      if (button) {
        // Llama a la función para abrir el navegador de archivos.
        openFileBrowser();
      }
    });
  }
  let allFiles = null; // Cache for the current chat's files

  async function openFileBrowser() {
    if (!state.currentChatId) return;
    fileBrowserModal.classList.remove('hidden');
    fileBrowserChatName.textContent = `Archivos en: ${currentChatName}`;
    fileListContainer.innerHTML = '<div class="loading-overlay"><div class="loading-spinner"></div></div>'; // Show loading state
    fileSearchInput.value = ''; // Limpiar búsqueda al abrir

    const result = await window.api.getChatFiles(state.currentChatId);
    if (result.success) {
      allFiles = result.data;
      // Activate the first tab that has content
      const firstTab = ['images', 'videos', 'documents', 'music', 'links'].find(cat => allFiles[cat].length > 0);
      if (firstTab) {
        const activeButton = fileTypeNav.querySelector(`[data-category="${firstTab}"]`);
        if (activeButton) {
          fileTypeNav.querySelectorAll('.file-type-btn').forEach(btn => btn.classList.remove('active'));
          activeButton.classList.add('active');
        }
        switchCategory(firstTab);
      } else {
        fileListContainer.innerHTML = '<p style="text-align: center; padding: 20px;">No se encontraron archivos o enlaces en este chat.</p>';
      }
    } else {
      fileListContainer.innerHTML = `<p style="color: red; text-align: center; padding: 20px;">${result.message}</p>`;
    }
  }

  function closeFileBrowser() {
    fileBrowserModal.classList.add('hidden');
    allFiles = null; // Clear cache
    fileSearchInput.value = '';
  }

  function switchCategory(category) {
    if (!allFiles) return;

    const files = allFiles[category];
    fileSearchInput.value = ''; // Reset search on tab switch

    if (category === 'images' || category === 'videos') {
      renderFileGrid(files, category);
    } else {
      renderFileList(files, category);
    }
  }

  function renderFileGrid(items, category) {
    if (items.length === 0) {
      fileListContainer.innerHTML = `<p style="text-align: center; padding: 20px;">No hay ${category} en este chat.</p>`;
      return;
    }
    const grid = document.createElement('div');
    grid.className = 'file-grid';
    items.forEach(item => {
      const gridItem = document.createElement('div');
      gridItem.className = 'file-grid-item';
      gridItem.dataset.action = 'open-path';
      gridItem.dataset.filepath = item.filepath;
      gridItem.dataset.filename = item.filename;

      const thumbnailSrc = item.thumbnail_path ? convertFileSrc(item.thumbnail_path) : convertFileSrc(item.filepath);
      
      gridItem.innerHTML = `<img src="${thumbnailSrc}" alt="${item.filename}" loading="lazy" onerror="this.src='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';">`;
      
      const nameDiv = document.createElement('div');
      nameDiv.className = 'file-name';
      nameDiv.textContent = item.filename;
      gridItem.appendChild(nameDiv);

      grid.appendChild(gridItem);
    });
    fileListContainer.innerHTML = '';
    fileListContainer.appendChild(grid);
  }

  function renderFileList(items, category) {
    if (items.length === 0) {
      fileListContainer.innerHTML = `<p style="text-align: center; padding: 20px;">No hay ${category} en este chat.</p>`;
      return;
    }
    const list = document.createElement('ul');
    list.className = 'file-list';
    items.forEach(item => {
      const listItem = document.createElement('li');
      listItem.className = 'file-list-item';
      
      let icon = '📄';
      if (category === 'music') icon = '🎵';
      if (category === 'links') icon = '🔗';

      const date = new Date(item.timestamp * 1000).toLocaleDateString();

      const filePath = category === 'links' ? item.url : item.filepath;
      const displayName = category === 'links' ? item.url : item.filename;

      listItem.dataset.action = 'open-path';
      // Añadir un atributo específico si el documento es un PDF
      if (category === 'documents' && item.filename.toLowerCase().endsWith('.pdf')) listItem.dataset.filetype = 'pdf';
      listItem.dataset.filepath = filePath;
      if (category !== 'links') {
        listItem.dataset.filename = item.filename;
      }
      listItem.innerHTML = `
        <div class="file-icon">${icon}</div>
        <div class="file-details">
          <div class="${category === 'links' ? 'file-link-url' : 'file-name-list'}">${displayName}</div>
          <div class="file-info">Enviado por ${item.sender} el ${date}</div>
        </div>
      `;
      list.appendChild(listItem);
    });
    fileListContainer.innerHTML = '';
    fileListContainer.appendChild(list);
  }

  /**
   * Maneja la búsqueda de archivos en el modal del navegador de archivos.
   * Utiliza debounce para mejorar el rendimiento.
   */
  const handleFileSearch = debounce(() => {
    if (!allFiles) return;

    const searchTerm = fileSearchInput.value.toLowerCase();
    const activeCategory = fileTypeNav.querySelector('.file-type-btn.active')?.dataset.category;

    if (!activeCategory) return;

    const originalItems = allFiles[activeCategory];

    // Dividir el término de búsqueda en palabras clave individuales
    const searchWords = searchTerm.trim().split(/\s+/).filter(word => word.length > 0);

    const filteredItems = originalItems.filter(item => {
      const nameToSearch = (activeCategory === 'links' ? item.url : item.filename).toLowerCase();

      if (searchWords.length === 0) {
        return true; // Si la búsqueda está vacía, mostrar todos los elementos
      }

      // Asegurarse de que el nombre del archivo contenga TODAS las palabras de búsqueda
      return searchWords.every(word => nameToSearch.includes(word));
    });

    if (activeCategory === 'images' || activeCategory === 'videos') {
      renderFileGrid(filteredItems, activeCategory);
    } else {
      renderFileList(filteredItems, activeCategory);
    }
  }, 300);

  /**
   * Muestra un visor de PDF dentro del modal del explorador de archivos.
   * @param {string} relativePath - La ruta relativa al archivo PDF.
   */
  async function showPdfPreview(relativePath) {
    const originalContent = fileListContainer.innerHTML; // Guardar el estado actual para poder volver

    // 1. Crear la UI del visor
    const viewerContainer = document.createElement('div');
    viewerContainer.className = 'pdf-viewer-container';
    viewerContainer.innerHTML = `
      <div class="pdf-viewer-header">
        <button id="pdf-back-btn" class="icon-button">&larr; Volver</button>
        <span id="pdf-page-info"></span>
        <div class="pdf-nav">
          <button id="pdf-prev-btn" class="icon-button">&lt; Ant</button>
          <button id="pdf-next-btn" class="icon-button">Sig &gt;</button>
        </div>
      </div>
      <div class="pdf-viewer-content">
        <div class="loading-overlay"><div class="loading-spinner"></div></div>
      </div>
    `;

    // 2. Reemplazar el contenido del modal
    fileListContainer.innerHTML = '';
    fileListContainer.appendChild(viewerContainer);

    // 3. Obtener referencias a los elementos de la UI y configurar estado inicial
    const backBtn = document.getElementById('pdf-back-btn');
    const pageInfo = document.getElementById('pdf-page-info');
    const prevBtn = document.getElementById('pdf-prev-btn');
    const nextBtn = document.getElementById('pdf-next-btn');
    const contentArea = viewerContainer.querySelector('.pdf-viewer-content');

    // Deshabilitar botones hasta que la carga sea exitosa
    prevBtn.disabled = true;
    nextBtn.disabled = true;

    // Adjuntar listener del botón "Volver" inmediatamente para garantizar que siempre funcione
    backBtn.addEventListener('click', () => {
      fileListContainer.innerHTML = originalContent;
    });

    // 4. Lógica de carga y renderizado de PDF.js
    try {
      // Cargar PDF.js dinámicamente si no está disponible
      if (typeof pdfjsLib === 'undefined') {
        const script = document.createElement('script');
        script.src = './lib/pdfjs/pdf.min.js';
        document.head.appendChild(script);
        await new Promise((resolve, reject) => {
          script.onload = resolve;
          script.onerror = () => reject(new Error('No se pudo cargar la librería PDF.js.'));
        });
      }
      // CORRECCIÓN: Configurar siempre el worker para evitar que la carga se congele en usos posteriores.
      pdfjsLib.GlobalWorkerOptions.workerSrc = `./lib/pdfjs/pdf.worker.min.js`;

      const result = await window.api.readFileBinary(relativePath);
      if (!result.success) {
        throw new Error(result.message);
      }
      
      const pdf = await pdfjsLib.getDocument(result.data).promise;
      let currentPageNum = 1;

      async function renderPage(num) {
        // Mostrar spinner mientras se renderiza la página
        contentArea.innerHTML = '<div class="loading-overlay"><div class="loading-spinner"></div></div>';
        const page = await pdf.getPage(num);
        const viewport = page.getViewport({ scale: 1.5 });
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        canvas.height = viewport.height;
        canvas.width = viewport.width;
        canvas.className = 'pdf-page-canvas';
        
        await page.render({ canvasContext: context, viewport }).promise;
        
        contentArea.innerHTML = '';
        contentArea.appendChild(canvas);
        
        pageInfo.textContent = `Página ${num} de ${pdf.numPages}`;
        prevBtn.disabled = num <= 1;
        nextBtn.disabled = num >= pdf.numPages;
        currentPageNum = num; // Actualizar el número de página actual
      }

      // Adjuntar listeners de navegación solo después de que el PDF se haya cargado
      prevBtn.addEventListener('click', () => { if (currentPageNum > 1) renderPage(currentPageNum - 1); });
      nextBtn.addEventListener('click', () => { if (currentPageNum < pdf.numPages) renderPage(currentPageNum + 1); });
      
      await renderPage(currentPageNum); // Renderizar la primera página

    } catch (error) {
      console.error('Error al cargar el PDF:', error); // Mantener el log para depuración
      if (error.name === 'PasswordException') {
        contentArea.innerHTML = `<p style="color: orange; text-align: center; padding: 20px;">Este PDF está protegido con contraseña y no se puede previsualizar.</p>`;
      } else {
        // Mensaje de error genérico para otros problemas (archivo dañado, etc.)
        contentArea.innerHTML = `<p style="color: red; text-align: center; padding: 20px;">No se pudo cargar el PDF. Puede que el archivo esté dañado o no sea compatible.</p>`;
      }
    }
  }

  // Event Listeners for File Browser
  if (fileSearchInput) fileSearchInput.addEventListener('input', handleFileSearch);
  if (closeFileBrowserModal) closeFileBrowserModal.addEventListener('click', closeFileBrowser);
  if (fileBrowserModal) fileBrowserModal.addEventListener('click', (e) => e.target === fileBrowserModal && closeFileBrowser());
  if (fileTypeNav) fileTypeNav.addEventListener('click', (e) => {
    const button = e.target.closest('.file-type-btn');
    if (button) {
      fileTypeNav.querySelectorAll('.file-type-btn').forEach(btn => btn.classList.remove('active'));
      button.classList.add('active');
      switchCategory(button.dataset.category);
    }
  });

  // --- GESTIÓN DE EVENTOS PARA EL CONTENEDOR DE ARCHIVOS ---
  let fileContextMenu = null;
  document.addEventListener('click', () => {
    if (fileContextMenu) {
      fileContextMenu.remove();
      fileContextMenu = null;
    }
  });

  if (fileListContainer) {
    // Evento para clic izquierdo (abrir archivo/PDF)
    fileListContainer.addEventListener('click', (e) => {
      const item = e.target.closest('[data-action="open-path"]');
      if (item && item.dataset.filepath) {
        if (item.dataset.filetype === 'pdf') {
          showPdfPreview(item.dataset.filepath);
        } else {
          window.api.openPath(item.dataset.filepath);
        }
      }
    });

    // Evento para clic derecho (menú contextual para copiar)
    fileListContainer.addEventListener('contextmenu', (event) => {
      event.preventDefault();

      if (fileContextMenu) {
        fileContextMenu.remove();
      }

      const itemElement = event.target.closest('[data-action="open-path"]');
      if (!itemElement) return;

      const relativePath = itemElement.dataset.filepath;
      const filename = itemElement.dataset.filename;
      const activeCategory = fileTypeNav.querySelector('.file-type-btn.active')?.dataset.category;

      fileContextMenu = document.createElement('div');
      fileContextMenu.className = 'context-menu'; // Reutilizamos el estilo del menú de chat

      const isLink = activeCategory === 'links';
      const menuItem = document.createElement('div');
      menuItem.className = 'context-menu-item';
      menuItem.textContent = isLink ? '🔗 Copiar enlace' : '📋 Copiar archivo';

      menuItem.addEventListener('click', async () => {
        if (isLink) {
          try {
            await navigator.clipboard.writeText(relativePath);
            showToast('Enlace copiado al portapapeles.');
          } catch (err) {
            showToast('Error al copiar el enlace.', 'error');
            console.error('Error al copiar enlace:', err);
          }
        } else {
          const result = await window.api.copyFileTo(relativePath, filename);
          if (result.success) {
            showToast(result.message, 'success');
          } else if (result.message !== 'Copia cancelada por el usuario.') {
            showToast(result.message, 'error');
          }
        }
      });

      fileContextMenu.appendChild(menuItem);
      document.body.appendChild(fileContextMenu);

      // Posicionar el menú y asegurarse de que esté por encima del modal
      fileContextMenu.style.position = 'fixed';
      fileContextMenu.style.left = `${event.clientX}px`;
      fileContextMenu.style.top = `${event.clientY}px`;
      fileContextMenu.style.zIndex = '2000';
    });
  }

  return { displayMessagesForChat, clearView };
}
