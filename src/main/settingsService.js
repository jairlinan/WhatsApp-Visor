/**
 * Lógica de negocio para gestionar la configuración de la aplicación.
 * @param {object} db - Objeto que contiene las instancias de las colecciones nedb.
 */
function createSettingsService(db) {
  return {
    /**
     * Obtiene un valor de configuración por su clave.
     * @param {string} key - La clave de la configuración.
     * @returns {Promise<string | null>} El valor como string, o null si no se encuentra.
     */
    async getSetting(key) {
      return new Promise((resolve, reject) => {
        db.settings.findOne({ key: key }, (err, doc) => {
          if (err) return reject(err);
          resolve(doc ? doc.value : null);
        });
      });
    },

    /**
     * Establece o actualiza un valor de configuración.
     * @param {string} key - La clave de la configuración.
     * @param {string} value - El valor a guardar (debe ser un string, ej. JSON.stringify).
     * @returns {Promise<void>}
     */
    async setSetting(key, value) {
      return new Promise((resolve, reject) => {
        db.settings.update(
          { key: key },
          { key: key, value: JSON.stringify(value) }, // Asegurar que el valor se guarde como string JSON
          { upsert: true }, // Inserta si no existe, actualiza si existe
          (err, numReplaced, upsert) => {
            if (err) return reject(err);
            resolve();
          }
        );
      });
    },
  };
}

module.exports = { createSettingsService };