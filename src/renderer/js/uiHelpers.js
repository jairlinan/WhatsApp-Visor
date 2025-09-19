/**
 * Convierte una ruta de archivo local a una URL segura que Electron puede renderizar.
 * @param {string} filePath - Ej: 'C:\Users\user\file.jpg'
 * @returns {string} - Ej: 'app://${filePath}'
 */
export function convertFileSrc(filePath) {
  return `app://${filePath}`;
}

/**
 * Muestra un mensaje en un elemento del DOM, aplicando estilos según el tipo.
 * @param {HTMLElement} element - El elemento del DOM donde se mostrará el mensaje.
 * @param {string} message - El texto del mensaje a mostrar.
 * @param {'success' | 'error' | 'info'} type - El tipo de mensaje para aplicar estilos.
 */
export function showMessage(element, message, type) {
  element.textContent = message;
  element.className = `message-area ${type}`; // Asumiendo que hay clases CSS para 'success', 'error', 'info'
  // Opcional: ocultar el mensaje después de un tiempo
  setTimeout(() => {
    element.textContent = '';
    element.className = 'message-area'; // Restablecer la clase base
  }, 5000);
}

/**
 * Muestra una notificación flotante (toast) en la esquina de la pantalla.
 * @param {string} message El mensaje a mostrar.
 * @param {'success' | 'error' | 'info'} type El tipo de toast a mostrar.
 */
export function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast ${type}`; // Añade la clase de tipo
  toast.textContent = message;

  container.appendChild(toast);

  // El toast se elimina a sí mismo después de que termina la animación de fadeOut
  toast.addEventListener('animationend', (e) => {
    if (e.animationName === 'fadeOut') {
      toast.remove();
    }
  });
}
