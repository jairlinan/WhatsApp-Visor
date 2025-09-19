/**
 * Módulo para gestionar la exportación de chats.
 */

export function initExport(state, elements) {
  const { exportChatButton } = elements;

  exportChatButton.addEventListener('click', async () => {
    if (!state.currentChatId) {
      alert('Por favor, selecciona un chat para exportar.');
      return;
    }

    exportChatButton.disabled = true;
    exportChatButton.textContent = 'Exportando...';

    const result = await window.api.exportChat(state.currentChatId);

    if (result.success) {
      alert(result.message);
    } else {
      alert(`Error al exportar chat: ${result.message}`);
    }

    exportChatButton.disabled = false;
    exportChatButton.textContent = 'Exportar';
  });
}