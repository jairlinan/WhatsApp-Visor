import { showToast } from './uiHelpers.js';

/**
 * Módulo para gestionar la importación de carpetas de chat.
 */
export function initImport(state, elements, callbacks) {
  // MEJORA: Utilizar el objeto 'elements' centralizado que pasa renderer.js
  const {
    importButton,
    importChatsBatchButton,
    batchImportProgressArea,
    batchImportList,
    batchImportSummary
  } = elements;

  if (importButton) {
    importButton.addEventListener('click', async () => {
      const filePath = await window.api.selectFolder(); // Esto invoca 'dialog:open-folder'

      if (filePath) {
        showToast(`Importando "${filePath.split(/[\\/]/).pop()}"...`);

        const result = await window.api.importChat(filePath);

        if (result.success) {
          showToast(result.message);
          if (callbacks.onChatImported) {
            callbacks.onChatImported(); // Para refrescar la lista de chats
          }
        } else {
          showToast(`Error: ${result.message}`, 'error');
        }
      }
    });
  }

  if (importChatsBatchButton) {
    importChatsBatchButton.addEventListener('click', async () => {
      // CORRECCIÓN: Ahora se esperan múltiples rutas de archivos, no de carpetas.
      const filePaths = await window.api.selectFoldersForBatchImport();

      if (filePaths && filePaths.length > 0) {
        batchImportProgressArea.classList.remove('hidden');
        batchImportList.innerHTML = ''; // Clear previous progress
        batchImportSummary.innerHTML = '';
        batchImportSummary.classList.add('hidden');

        // Start batch import
        window.api.importChatsBatch(filePaths);
      }
    });
  }

  // Escucha los eventos de progreso de importación por lotes a través del preload script.
  // Esto es más seguro que usar ipcRenderer directamente en el renderer.
  window.api.onBatchImportProgress((progress) => {
    const listItem = document.createElement('li');
    listItem.textContent = progress.message;

    if (progress.type === 'progress') {
      listItem.classList.add('import-progress-item');
      batchImportList.appendChild(listItem);
    } else if (progress.type === 'complete') {
      if (progress.success) {
        showToast(progress.message, 'success');
      } else {
        showToast(progress.message, 'error');
        batchImportSummary.classList.remove('hidden');
        let summaryHtml = '<h4>Archivos no importados:</h4><ul>';
        progress.failedImports.forEach(item => {
          summaryHtml += `<li>${item.chatName}: ${item.reason}</li>`;
        });
        summaryHtml += '</ul>';
        batchImportSummary.innerHTML = summaryHtml;
      }
      // Refresh chat list after batch import
      if (callbacks.onChatImported) {
        callbacks.onChatImported();
      }
      // Optionally hide progress area after a delay
      setTimeout(() => {
        batchImportProgressArea.classList.add('hidden');
      }, 5000); // Hide after 5 seconds
    }
  });
}