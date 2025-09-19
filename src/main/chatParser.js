const fs = require('fs');
const path = require('path');

/**
 * Analiza el contenido de un archivo de chat de WhatsApp y lo convierte en un array de objetos de mensaje.
 * @param {string} chatContent El contenido completo del archivo .txt del chat.
 * @returns {Array<Object>} Un array de objetos, donde cada objeto representa un mensaje.
 */
function parseChat(chatContent) {
  const messages = [];
  const lines = chatContent.split('\n');

  // Regex para capturar la fecha, hora, autor y el inicio del mensaje.
  // Modificado para ser más flexible con los espacios (ej. U+202F NARROW NO-BREAK SPACE) y formatos de hora.
  // Grupo 1: Fecha (ej. 29/5/2025)
  // Grupo 2: Hora completa (ej. 7:36 p. m. o 19:36)
  // Grupo 3: Autor y mensaje (Autor: Mensaje) O Mensaje de sistema
  const messageRegex = /^(\d{1,2}\/\d{1,2}\/\d{2,4}),?\s+((?:\d{1,2}:\d{2})[^-\n]+?)\s+-\s+(.*)/i;

  // Regex para identificar archivos adjuntos dentro de un mensaje.
  // Formato: ‎FILENAME.ext (archivo adjunto)
  const attachmentRegex = /^\u200e?(.+?)\s\(archivo adjunto\)$/;

  let currentMessage = null;

  for (const line of lines) {
    const match = line.match(messageRegex);

    if (match) {
      // Si encontramos una nueva línea de mensaje, guardamos la anterior (si existe)
      if (currentMessage) {
        messages.push(currentMessage);
      }

      const [, dateStr, timeStr, rest] = match;
      const timestamp = parseTimestamp(dateStr, timeStr);

      let sender = null;
      let text = rest;
      let messageType = 'text'; // Por defecto es texto

      // Separamos el autor del mensaje si existe el separador ":"
      const senderSeparatorIndex = rest.indexOf(': ');
      if (senderSeparatorIndex !== -1) {
        sender = rest.substring(0, senderSeparatorIndex);
        text = rest.substring(senderSeparatorIndex + 2);
      } else {
        // Si no hay separador de autor, es un mensaje de sistema
        messageType = 'system';
      }

      currentMessage = {
        timestamp,
        sender,
        text: text.trim(),
        attachment: null,
        messageType,
      };

      // Verificamos si el texto del mensaje es en realidad un archivo adjunto
      // o un mensaje de sistema específico de adjunto
      const attachmentMatch = currentMessage.text.match(attachmentRegex);
      if (attachmentMatch) {
        currentMessage.messageType = 'media';
        currentMessage.attachment = {
          filename: attachmentMatch[1]
        };
        currentMessage.text = ''; // El texto principal es el adjunto
      } else if (currentMessage.text.includes('Mensaje eliminado')) {
        currentMessage.messageType = 'system';
      } else if (currentMessage.text.includes('cambió tu código de seguridad')) {
        currentMessage.messageType = 'system';
      }
      // Puedes añadir más detecciones de mensajes de sistema aquí

    } else if (currentMessage && line.trim() !== '') {
      // Si la línea no es un nuevo mensaje, es una continuación del anterior.
      // Lo añadimos como texto multilínea.
      currentMessage.text += '\n' + line.trim();
    }
  }

  // No olvides guardar el último mensaje del bucle
  if (currentMessage) {
    messages.push(currentMessage);
  }

  return messages;
}

/**
 * Convierte el formato de fecha y hora de WhatsApp a un timestamp UNIX (en segundos).
 * @param {string} dateStr - Ej: "29/5/2025"
 * @param {string} timeStr - Ej: "7:36 p. m."
 * @returns {number} El timestamp en segundos.
 */
function parseTimestamp(dateStr, timeStr) {
  const [day, month, year] = dateStr.split('/').map(Number);
  
  let hours, minutes;
  const timeParts = timeStr.replace(/\s*([ap])\.?\s*m\.?/i, ' $1m').split(' '); // Normalizar "p. m." a "pm"
  
  if (timeParts.length === 2) { // Formato 12h (ej. "7:36 pm")
    let [h, m] = timeParts[0].split(':').map(Number);
    const period = timeParts[1].toLowerCase();

    if (period === 'pm' && h < 12) {
      h += 12;
    }
    if (period === 'am' && h === 12) { // Medianoche (12:xx am)
      h = 0;
    }
    hours = h;
    minutes = m;
  } else { // Formato 24h (ej. "19:36")
    [hours, minutes] = timeStr.split(':').map(Number);
  }

  // Creamos la fecha en UTC para evitar problemas de zona horaria
  // Nota: month - 1 porque los meses en JS son 0-indexados
  const date = new Date(Date.UTC(year, month - 1, day, hours, minutes));
  return Math.floor(date.getTime() / 1000);
}

module.exports = { parseChat };