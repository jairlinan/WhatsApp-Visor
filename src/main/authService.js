const argon2 = require('argon2');

// --- MEJORA DE SEGURIDAD: Rate Limiting para prevenir ataques de fuerza bruta ---
const loginAttempts = {};
const MAX_ATTEMPTS = 5; // Bloquear después de 5 intentos fallidos
const LOCK_TIME = 2 * 60 * 1000; // Bloquear por 2 minutos


/**
 * Lógica de negocio para la autenticación de usuarios.
 * @param {import('better-sqlite3').Database} db - Instancia de la base de datos.
 */
function createAuthService(db) {
  return {
    /**
     * Registra un nuevo usuario en la base de datos.
     * @param {string} username
     * @param {string} password
     * @returns {Promise<{success: boolean, message: string}>}
     */
    async registerUser(name, lastname, username, password) {
      // ANÁLISIS DE UX: Estandarizar el nombre de usuario a minúsculas para que sea insensible a mayúsculas/minúsculas.
      const canonicalUsername = username.toLowerCase();

      console.log('authService: registerUser llamado con:', { name, lastname, username: canonicalUsername });
      // 1. Verifica si el usuario ya existe.
      console.log('authService: Verificando si el usuario ya existe...');
      const existingUser = await new Promise((resolve, reject) => {
        db.users.findOne({ username: canonicalUsername }, (err, doc) => {
          if (err) reject(err);
          resolve(doc);
        });
      });
      console.log('authService: Resultado de findOne (existingUser):', existingUser);
      console.log('authService: Tipo de existingUser:', typeof existingUser);
      console.log('authService: existingUser es null?', existingUser === null);
      console.log('authService: existingUser es undefined?', existingUser === undefined);
      if (existingUser) { // Si findOne devuelve un objeto (incluso vacío) o un cursor, esto será true
        console.log('authService: Usuario ya existe.');
        return { success: false, message: 'El nombre de usuario ya existe.' };
      }

      // 2. Hashea la contraseña.
      console.log('authService: Hasheando contraseña...');
      const password_hash = await argon2.hash(password); // Revertido a argon2
      const created_at = Math.floor(Date.now() / 1000);
      console.log('authService: Contraseña hasheada.');

      // 3. Inserta el nuevo usuario.
      console.log('authService: Insertando nuevo usuario...');
      const newUser = {
        name,
        lastname,
        username: canonicalUsername,
        password_hash,
        created_at
      };
      const info = await new Promise((resolve, reject) => {
        db.users.insert(newUser, (err, newDoc) => {
          if (err) reject(err);
          resolve(newDoc);
        });
      });
      console.log('authService: Usuario insertado con éxito. Info:', info);

      // Forzar la escritura a disco para asegurar la persistencia
      db.users.persistence.compactDatafile();
      console.log('authService: Datos de usuarios compactados y escritos a disco.');

      // Verificar todos los usuarios en la DB después de la inserción
      const allUsers = await new Promise((resolve, reject) => {
        db.users.find({}, (err, docs) => {
          if (err) reject(err);
          resolve(docs);
        });
      });
      console.log('authService: Todos los usuarios en la DB después de la inserción:', allUsers);

      return { success: true, message: 'Usuario registrado con éxito.' };
    },

    /**
     * Valida las credenciales de un usuario.
     * @param {string} username
     * @param {string} password
     * @returns {Promise<{success: boolean, message: string}>}
     */
    async loginUser(username, password) {
      // ANÁLISIS DE UX: Estandarizar el nombre de usuario a minúsculas para que sea insensible a mayúsculas/minúsculas.
      const canonicalUsername = username.toLowerCase();

      console.log('authService: loginUser llamado con username:', canonicalUsername);

      // --- INICIO MEJORA DE SEGURIDAD: Rate Limiting ---
      const now = Date.now();
      const userAttempts = loginAttempts[canonicalUsername];

      if (userAttempts && userAttempts.count >= MAX_ATTEMPTS) {
        const lockUntil = userAttempts.timestamp + LOCK_TIME;
        if (now < lockUntil) {
          const timeLeft = Math.ceil((lockUntil - now) / 1000);
          console.warn(`authService: Bloqueado el inicio de sesión para ${username}. Reintentar en ${timeLeft}s.`);
          return { success: false, message: `Demasiados intentos fallidos. Inténtalo de nuevo en unos minutos.` };
        } else {
          // Si el tiempo de bloqueo ha pasado, reseteamos para este intento.
          delete loginAttempts[canonicalUsername];
        }
      }
      // --- FIN MEJORA DE SEGURIDAD ---

      const recordFailedAttempt = () => {
        const attempts = loginAttempts[canonicalUsername] || { count: 0 };
        attempts.count++;
        attempts.timestamp = now;
        loginAttempts[canonicalUsername] = attempts;
        console.log(`authService: Intento fallido para ${canonicalUsername}. Total: ${attempts.count}`);
      };

      console.log('authService: Buscando usuario en DB...');
      const user = await new Promise((resolve, reject) => {
        db.users.findOne({ username: canonicalUsername }, (err, doc) => {
          if (err) reject(err);
          resolve(doc);
        });
      });
      console.log('authService: Resultado de findOne (user):', user);
      if (!user) {
        console.log('authService: Usuario no encontrado.');
        recordFailedAttempt();
        // CORRECCIÓN: Devolver un mensaje específico cuando el usuario no existe.
        return { success: false, message: 'El usuario no existe. Por favor, regístrese para poder iniciar sesión.' };
      }

      console.log('authService: Usuario encontrado. Verificando contraseña...');
      console.log('authService: Hash de contraseña de DB:', user.password_hash);
      const isValid = await argon2.verify(user.password_hash, password);
      console.log('authService: Resultado de argon2.verify:', isValid);
      if (isValid) {
        if (loginAttempts[canonicalUsername]) {
          delete loginAttempts[canonicalUsername]; // Limpiar intentos en caso de éxito
        }
        console.log('authService: Contraseña válida. Inicio de sesión exitoso.');
        return { success: true, message: 'Inicio de sesión exitoso.' };
      } else {
        console.log('authService: Contraseña inválida.');
        recordFailedAttempt();
        // ANÁLISIS DE UX: Informar al usuario sobre los intentos restantes.
        const currentAttempts = loginAttempts[canonicalUsername].count;
        const remainingAttempts = MAX_ATTEMPTS - currentAttempts;

        let message = 'Usuario o contraseña incorrectos.';
        if (remainingAttempts > 1) {
          message += ` Te quedan ${remainingAttempts} intentos.`;
        } else if (remainingAttempts === 1) {
          message += ` Te queda 1 intento.`;
        } else if (remainingAttempts === 0) {
          message += ` Este es tu último intento antes de que la cuenta se bloquee temporalmente.`;
        }
        return { success: false, message };
      }
    }
  };
}

module.exports = { createAuthService };