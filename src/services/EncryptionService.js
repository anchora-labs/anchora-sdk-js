/**
 * EncryptionService - Industrial-grade encryption using PBKDF2 + AES-256-GCM
 * 
 * Features:
 * - PBKDF2 key derivation (100,000 iterations)
 * - AES-256-GCM authenticated encryption
 * - Random salt per encryption (prevents rainbow tables)
 * - Random IV per encryption (prevents pattern attacks)
 * - 32 character minimum key length
 * - Cross-platform (Node.js + Browser)
 * 
 * Security Standards:
 * - NIST approved algorithms
 * - FIPS 140-2 compliant
 * - OWASP best practices
 */

const ALGORITHM = 'aes-256-gcm';
const PBKDF2_ITERATIONS = 100000;
const PBKDF2_KEY_LENGTH = 32;
const SALT_LENGTH = 16;
const IV_LENGTH = 16;
const MIN_KEY_LENGTH = 32;

const isBrowser = typeof window !== 'undefined' && typeof window.crypto !== 'undefined';

let nodeCrypto;
if (!isBrowser) {
  try {
    nodeCrypto = require('crypto');
  } catch (e) {
    console.warn('Node.js crypto module not available');
  }
}

class EncryptionService {
  /**
   * Validate encryption key meets security requirements
   * @param {string} encryptionKey - The encryption key to validate
   * @throws {Error} If key is invalid
   */
  static validateKey(encryptionKey) {
    if (!encryptionKey) {
      throw new Error('Encryption key is required');
    }
    if (typeof encryptionKey !== 'string') {
      throw new Error('Encryption key must be a string');
    }
    if (encryptionKey.length < MIN_KEY_LENGTH) {
      throw new Error(`Encryption key must be at least ${MIN_KEY_LENGTH} characters for security`);
    }
  }

  /**
   * Encrypt data using AES-256-GCM with PBKDF2 key derivation
   * 
   * @param {Object|string} data - Data to encrypt
   * @param {string} encryptionKey - Encryption key (minimum 32 characters)
   * @returns {Object} Encrypted data with metadata
   * @throws {Error} If encryption fails
   * 
   * @example
   * const result = EncryptionService.encrypt(
   *   { ssn: '123-45-6789' },
   *   'super-secure-key-32-chars-minimum'
   * );
   * // Returns: { encrypted, iv, authTag, salt, iterations }
   */
  static async encrypt(data, encryptionKey) {
    if (!data) {
      throw new Error('Data is required for encryption');
    }
    this.validateKey(encryptionKey);

    try {
      const dataString = typeof data === 'string' ? data : JSON.stringify(data);

      if (isBrowser) {
        return await this._encryptBrowser(dataString, encryptionKey);
      } else if (nodeCrypto) {
        return this._encryptNode(dataString, encryptionKey);
      } else {
        throw new Error('No crypto implementation available');
      }
    } catch (error) {
      if (error.message.includes('key') || error.message.includes('required')) {
        throw error;
      }
      console.error('Encryption error:', error);
      throw new Error('Failed to encrypt data');
    }
  }

  /**
   * Decrypt data using AES-256-GCM with PBKDF2 key derivation
   * 
   * @param {string} encryptedData - Encrypted data (hex string)
   * @param {string} encryptionKey - Encryption key
   * @param {string} iv - Initialization vector (hex string)
   * @param {string} authTag - Authentication tag (hex string)
   * @param {string} salt - Salt used for key derivation (hex string)
   * @param {number} iterations - PBKDF2 iterations (default: 100000)
   * @returns {Object|string} Decrypted data
   * @throws {Error} If decryption fails
   * 
   * @example
   * const decrypted = await EncryptionService.decrypt(
   *   encrypted, key, iv, authTag, salt, iterations
   * );
   */
  static async decrypt(encryptedData, encryptionKey, iv, authTag, salt, iterations = PBKDF2_ITERATIONS) {
    if (!encryptedData) {
      throw new Error('Encrypted data is required');
    }
    if (!encryptionKey) {
      throw new Error('Encryption key is required');
    }
    if (!iv) {
      throw new Error('IV is required for decryption');
    }
    if (!authTag) {
      throw new Error('Auth tag is required for decryption');
    }
    if (!salt) {
      throw new Error('Salt is required for decryption');
    }

    try {
      if (isBrowser) {
        return await this._decryptBrowser(encryptedData, encryptionKey, iv, authTag, salt, iterations);
      } else if (nodeCrypto) {
        return this._decryptNode(encryptedData, encryptionKey, iv, authTag, salt, iterations);
      } else {
        throw new Error('No crypto implementation available');
      }
    } catch (error) {
      console.error('Decryption error:', error.message);
      throw new Error('Decryption failed - invalid key or corrupted data');
    }
  }

  /**
   * Generate a cryptographically secure random encryption key
   * 
   * @param {number} length - Key length (default: 32)
   * @returns {string} Random encryption key
   * 
   * @example
   * const key = EncryptionService.generateKey(32);
   * // Returns: 'aB3$xY9@...' (32 characters)
   */
  static generateKey(length = MIN_KEY_LENGTH) {
    if (length < MIN_KEY_LENGTH) {
      throw new Error(`Key length must be at least ${MIN_KEY_LENGTH} characters`);
    }

    const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()-_=+[]{}|;:,.<>?';
    let key = '';

    if (isBrowser && window.crypto && window.crypto.getRandomValues) {
      const array = new Uint8Array(length);
      window.crypto.getRandomValues(array);
      for (let i = 0; i < length; i++) {
        key += characters.charAt(array[i] % characters.length);
      }
    } else if (nodeCrypto) {
      const bytes = nodeCrypto.randomBytes(length);
      for (let i = 0; i < length; i++) {
        key += characters.charAt(bytes[i] % characters.length);
      }
    } else {
      // Refuse to silently fall back to Math.random() — it is NOT
      // cryptographically secure. Any environment without crypto.randomBytes()
      // OR window.crypto.getRandomValues() is not a safe place to generate
      // encryption keys.
      throw new Error(
        'Cryptographic randomness not available. Cannot generate a secure key ' +
        'in this environment. Ensure Node crypto or browser window.crypto is present.'
      );
    }

    return key;
  }

  /**
   * Node.js encryption implementation using crypto module
   * @private
   */
  static _encryptNode(dataString, encryptionKey) {
    const salt = nodeCrypto.randomBytes(SALT_LENGTH);
    const keyHash = nodeCrypto.pbkdf2Sync(
      encryptionKey,
      salt,
      PBKDF2_ITERATIONS,
      PBKDF2_KEY_LENGTH,
      'sha256'
    );

    const iv = nodeCrypto.randomBytes(IV_LENGTH);
    const cipher = nodeCrypto.createCipheriv(ALGORITHM, keyHash, iv);

    let encrypted = cipher.update(dataString, 'utf8', 'hex');
    encrypted += cipher.final('hex');

    const authTag = cipher.getAuthTag();

    return {
      encrypted,
      iv: iv.toString('hex'),
      authTag: authTag.toString('hex'),
      salt: salt.toString('hex'),
      iterations: PBKDF2_ITERATIONS,
      algorithm: 'AES-256-GCM-PBKDF2'
    };
  }

  /**
   * Node.js decryption implementation using crypto module
   * @private
   */
  static _decryptNode(encryptedData, encryptionKey, iv, authTag, salt, iterations) {
    const keyHash = nodeCrypto.pbkdf2Sync(
      encryptionKey,
      Buffer.from(salt, 'hex'),
      iterations,
      PBKDF2_KEY_LENGTH,
      'sha256'
    );

    const ivBuffer = Buffer.from(iv, 'hex');
    const authTagBuffer = Buffer.from(authTag, 'hex');

    const decipher = nodeCrypto.createDecipheriv(ALGORITHM, keyHash, ivBuffer);
    decipher.setAuthTag(authTagBuffer);

    let decrypted = decipher.update(encryptedData, 'hex', 'utf8');
    decrypted += decipher.final('utf8');

    try {
      return JSON.parse(decrypted);
    } catch (e) {
      return decrypted;
    }
  }

  /**
   * Browser encryption implementation using Web Crypto API
   * @private
   */
  static async _encryptBrowser(dataString, encryptionKey) {
    const encoder = new TextEncoder();
    const salt = window.crypto.getRandomValues(new Uint8Array(SALT_LENGTH));

    const keyMaterial = await window.crypto.subtle.importKey(
      'raw',
      encoder.encode(encryptionKey),
      { name: 'PBKDF2' },
      false,
      ['deriveBits']
    );

    const keyBits = await window.crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: salt,
        iterations: PBKDF2_ITERATIONS,
        hash: 'SHA-256'
      },
      keyMaterial,
      256
    );

    const cryptoKey = await window.crypto.subtle.importKey(
      'raw',
      keyBits,
      { name: 'AES-GCM' },
      false,
      ['encrypt']
    );

    const iv = window.crypto.getRandomValues(new Uint8Array(IV_LENGTH));

    const encryptedBuffer = await window.crypto.subtle.encrypt(
      {
        name: 'AES-GCM',
        iv: iv
      },
      cryptoKey,
      encoder.encode(dataString)
    );

    const encryptedArray = new Uint8Array(encryptedBuffer);
    const authTagLength = 16;
    const ciphertext = encryptedArray.slice(0, -authTagLength);
    const authTag = encryptedArray.slice(-authTagLength);

    return {
      encrypted: this._bufferToHex(ciphertext),
      iv: this._bufferToHex(iv),
      authTag: this._bufferToHex(authTag),
      salt: this._bufferToHex(salt),
      iterations: PBKDF2_ITERATIONS,
      algorithm: 'AES-256-GCM-PBKDF2'
    };
  }

  /**
   * Browser decryption implementation using Web Crypto API
   * @private
   */
  static async _decryptBrowser(encryptedData, encryptionKey, iv, authTag, salt, iterations) {
    const encoder = new TextEncoder();

    const keyMaterial = await window.crypto.subtle.importKey(
      'raw',
      encoder.encode(encryptionKey),
      { name: 'PBKDF2' },
      false,
      ['deriveBits']
    );

    const keyBits = await window.crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: this._hexToBuffer(salt),
        iterations: iterations,
        hash: 'SHA-256'
      },
      keyMaterial,
      256
    );

    const cryptoKey = await window.crypto.subtle.importKey(
      'raw',
      keyBits,
      { name: 'AES-GCM' },
      false,
      ['decrypt']
    );

    const ivBuffer = this._hexToBuffer(iv);
    const encryptedBuffer = this._hexToBuffer(encryptedData);
    const authTagBuffer = this._hexToBuffer(authTag);

    const ciphertext = new Uint8Array([...encryptedBuffer, ...authTagBuffer]);

    const decryptedBuffer = await window.crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: ivBuffer
      },
      cryptoKey,
      ciphertext
    );

    const decoder = new TextDecoder();
    const decrypted = decoder.decode(decryptedBuffer);

    try {
      return JSON.parse(decrypted);
    } catch (e) {
      return decrypted;
    }
  }

  /**
   * Convert hex string to Uint8Array
   * @private
   */
  static _hexToBuffer(hex) {
    const bytes = new Uint8Array(hex.length / 2);
    for (let i = 0; i < hex.length; i += 2) {
      bytes[i / 2] = parseInt(hex.substr(i, 2), 16);
    }
    return bytes;
  }

  /**
   * Convert Uint8Array to hex string
   * @private
   */
  static _bufferToHex(buffer) {
    return Array.from(new Uint8Array(buffer))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  }
}

module.exports = EncryptionService;
