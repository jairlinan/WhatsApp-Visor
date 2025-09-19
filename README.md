# WhatsApp Visor

> Un gestor de conversaciones y archivos de WhatsApp, diseñado para funcionar de forma local y segura en tu escritorio.

WhatsApp Visor es una aplicación de escritorio creada con Electron que te permite importar, visualizar y gestionar tus archivos de chat exportados de WhatsApp. Olvídate de tener tus conversaciones importantes perdidas en una carpeta; con esta herramienta puedes organizarlas, leerlas y buscar en ellas de manera eficiente y privada.

## ✨ Características Principales

*   **Seguridad Local:** Tus conversaciones se guardan y se gestionan en tu propia computadora. Incluye un sistema de autenticación de usuarios para que solo tú tengas acceso.
*   **Importación Flexible:**
    *   Importa conversaciones individuales (`.zip`).
    *   Realiza importaciones masivas de múltiples archivos (`.zip`) a la vez con una barra de progreso.
*   **Visualización Clásica:** Lee tus chats en el formato familiar de burbujas de conversación, distinguiendo entre remitente y destinatario.
*   **Navegador de Archivos Integrado:**
    *   Explora todas las imágenes, videos, audios, documentos y enlaces de un chat en una única ventana.
    *   Filtra los archivos por categoría y búscalos por nombre.
*   **Búsqueda y Filtro:**
    *   Busca mensajes por palabra o frase dentro de una conversación.
    *   Filtra los mensajes por una fecha específica usando un calendario.
*   **Gestión de Chats:**
    *   Elimina conversaciones que ya no necesites.
    *   Exporta un chat importado para tener una copia de seguridad.

## 🚀 Tecnologías Utilizadas

*   **Framework:** Electron
*   **Base de Datos:** NeDB y SQLite para la gestión de datos.
*   **Lenguajes:** JavaScript, HTML, CSS
*   **Empaquetado:** electron-builder

## 🛠️ Scripts Disponibles

En el archivo `package.json`, encontrarás los siguientes scripts:

*   `npm start`: Ejecuta la aplicación en modo de desarrollo.
*   `npm run dist`: Empaqueta la aplicación en un instalador distribuible (por ejemplo, un `.exe` para Windows).

## 📄 Licencia

Este proyecto está bajo la Licencia MIT.

## ✍️ Autor

*   **JairLinan**
