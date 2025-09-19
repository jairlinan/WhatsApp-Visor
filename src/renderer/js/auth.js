import { showMessage } from './uiHelpers.js';

/**
 * Módulo para gestionar la autenticación de usuarios (registro e inicio de sesión).
 */

export function initAuth(state, elements, callbacks) {
  const {
    loginView,
    registerView,
    showRegisterLink,
    showLoginLink,
    registerForm,
    loginForm,
    messageArea,
 
    // Asegurarse de que estos estén desestructurados si se usan directamente
    registerNameInput,
    registerLastnameInput,
    registerUsernameInput,
    registerPasswordInput,
  } = elements;

  // Pre-fill username if remembered
  window.api.getLastUsername().then(result => {
    if (result.success && result.data) {
      document.getElementById('login-username').value = result.data;
    }
  }).catch(error => {
    console.error('Error al obtener el último nombre de usuario:', error);
  });

  showRegisterLink.addEventListener('click', (e) => {
    e.preventDefault();
    loginView.classList.add('hidden');
    registerView.classList.remove('hidden');
    messageArea.textContent = '';
  });

  showLoginLink.addEventListener('click', (e) => {
    e.preventDefault();
    registerView.classList.add('hidden');
    loginView.classList.remove('hidden');
    messageArea.textContent = '';
  });

    registerForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = registerNameInput.value; // Usar la variable desestructurada
    const lastname = registerLastnameInput.value; // Usar la variable desestructurada
    const username = registerUsernameInput.value; // Usar la variable desestructurada
    const password = registerPasswordInput.value; // Usar la variable desestructurada

    //console.log('Frontend: Enviando datos de registro (desde inputs):', { name, lastname, username, password: '***' }); // Ocultar contraseña

    const result = await window.api.registerUser(name, lastname, username, password);

    if (result.success) {
      showMessage(messageArea, result.message, 'success');
      // Opcional: cambiar a la vista de login después del registro exitoso
      loginView.classList.remove('hidden');
      registerView.classList.add('hidden');
    } else {
      showMessage(messageArea, result.message, 'error');
    }
  });

  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const username = document.getElementById('login-username').value;
    const password = document.getElementById('login-password').value;
    const result = await window.api.loginUser({ username, password });

    if (result.success) {
      // Notificar al orquestador que el login fue exitoso
      if (callbacks.onLoginSuccess) {
        callbacks.onLoginSuccess(result.username);
      }
      // Save last successful username
      window.api.setLastUsername(username).catch(error => {
        console.error('Error al guardar el último nombre de usuario:', error);
      });
    } else {
      messageArea.textContent = result.message;
      messageArea.style.color = 'red';
    }
  });

  return {}; // No se necesita exportar funciones adicionales por ahora
}