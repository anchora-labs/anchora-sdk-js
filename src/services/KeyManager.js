/**
 * Anchora Key Manager — Client-Side Cryptographic Key Management
 *
 * Handles key generation (X25519, Ed25519), key registration, key exchange (X3DH),
 * key rotation, backup/recovery, and revocation.
 *
 * SECURITY: Private keys are generated and stay on the client device.
 * The server only stores public keys and encrypted backups (opaque blobs).
 *
 * Algorithms:
 * - X25519: Key exchange (Diffie-Hellman)
 * - Ed25519: Digital signatures
 * - AES-256-GCM: Symmetric encryption (via EncryptionService)
 * - HKDF-SHA-256: Key derivation from shared secrets
 * - Argon2id: Password-based backup encryption (client-side)
 *
 * @module services/KeyManager
 */

const crypto = require('crypto');

// @noble/curves provides audited Ed25519↔X25519 conversion (RFC 7748 +
// Signal's XEdDSA approach). We need it for X3DH because the IDENTITY key
// in our protocol is Ed25519 (so it can sign signed-pre-keys) but the
// DH operations in X3DH must use X25519. Without this conversion, dh1
// and dh2 would silently produce a wrong (insecure) shared secret.
const { edwardsToMontgomeryPub, edwardsToMontgomeryPriv } = require('@noble/curves/ed25519');

const isBrowser = typeof window !== 'undefined' && typeof window.crypto !== 'undefined';

class KeyManager {
  /**
   * @param {Object} client - AnchoraClient instance
   */
  constructor(client) {
    this._client = client;
  }

  // ==========================================
  // CLIENT-SIDE CRYPTO (No Network)
  // ==========================================

  /**
   * Generate X25519 key pair for key exchange
   * @returns {{ publicKey: string, privateKey: string }} Hex-encoded keys (32 bytes each)
   */
  generateX25519KeyPair() {
    if (isBrowser) {
      return this._generateX25519Browser();
    }
    return this._generateX25519Node();
  }

  /**
   * Generate Ed25519 key pair for signing
   * @returns {{ publicKey: string, privateKey: string }} Hex-encoded keys
   */
  generateEd25519KeyPair() {
    if (isBrowser) {
      return this._generateEd25519Browser();
    }
    return this._generateEd25519Node();
  }

  /**
   * Sign data with Ed25519 private key
   * @param {Buffer|string} message - Data to sign
   * @param {string} privateKeyHex - Hex-encoded Ed25519 private key
   * @returns {string} Hex-encoded signature (128 chars)
   */
  sign(message, privateKeyHex) {
    const msgBuffer = Buffer.isBuffer(message) ? message : Buffer.from(message, 'hex');
    const privateKeyDer = this._ed25519PrivateKeyToDer(privateKeyHex);
    const privateKey = crypto.createPrivateKey({
      key: privateKeyDer,
      format: 'der',
      type: 'pkcs8',
    });
    const signature = crypto.sign(null, msgBuffer, privateKey);
    return signature.toString('hex');
  }

  /**
   * Generate a complete key set for registration
   * @param {number} oneTimePreKeyCount - Number of OPKs to generate (default: 20)
   * @returns {{ privateKeys: Object, registrationPayload: Object }}
   */
  generateKeySet(oneTimePreKeyCount = 20) {
    // Identity key (Ed25519) — long-term
    const identityKeyPair = this.generateEd25519KeyPair();

    // Signed pre-key (X25519) — medium-term, signed by identity key
    const signedPreKeyPair = this.generateX25519KeyPair();
    const signedPreKeyId = `spk_${crypto.randomBytes(8).toString('hex')}`;
    const signature = this.sign(
      Buffer.from(signedPreKeyPair.publicKey, 'hex'),
      identityKeyPair.privateKey
    );

    // One-time pre-keys (X25519) — ephemeral
    const oneTimePreKeys = [];
    const oneTimePreKeyPairs = [];
    for (let i = 0; i < oneTimePreKeyCount; i++) {
      const opkPair = this.generateX25519KeyPair();
      const opkId = `opk_${crypto.randomBytes(8).toString('hex')}`;
      oneTimePreKeys.push({ keyId: opkId, publicKey: opkPair.publicKey });
      oneTimePreKeyPairs.push({ keyId: opkId, publicKey: opkPair.publicKey, privateKey: opkPair.privateKey });
    }

    return {
      // PRIVATE — keep locally, NEVER send to server
      privateKeys: {
        identityKey: identityKeyPair.privateKey,
        signedPreKey: { keyId: signedPreKeyId, privateKey: signedPreKeyPair.privateKey },
        oneTimePreKeys: oneTimePreKeyPairs,
      },
      // PUBLIC — send to server via registerKeys()
      registrationPayload: {
        identityKey: identityKeyPair.publicKey,
        signedPreKey: {
          keyId: signedPreKeyId,
          publicKey: signedPreKeyPair.publicKey,
          signature,
        },
        oneTimePreKeys,
      },
    };
  }

  /**
   * Compute HKDF-SHA-256 key derivation
   * @param {Buffer} inputKeyMaterial - IKM
   * @param {number} length - Output length in bytes
   * @param {Buffer} [salt] - Optional salt
   * @param {Buffer} [info] - Optional context info
   * @returns {Buffer} Derived key
   */
  hkdf(inputKeyMaterial, length, salt, info) {
    const actualSalt = salt || Buffer.alloc(32, 0);
    const prk = crypto.createHmac('sha256', actualSalt).update(inputKeyMaterial).digest();

    const infoBuffer = info || Buffer.alloc(0);
    let t = Buffer.alloc(0);
    let okm = Buffer.alloc(0);
    let i = 1;

    while (okm.length < length) {
      const input = Buffer.concat([t, infoBuffer, Buffer.from([i])]);
      t = crypto.createHmac('sha256', prk).update(input).digest();
      okm = Buffer.concat([okm, t]);
      i++;
    }

    return okm.subarray(0, length);
  }

  /**
   * Perform X25519 Diffie-Hellman key exchange
   * @param {string} privateKeyHex - Our X25519 private key (hex)
   * @param {string} publicKeyHex - Their X25519 public key (hex)
   * @returns {Buffer} 32-byte shared secret
   */
  x25519(privateKeyHex, publicKeyHex) {
    const privateKeyDer = this._x25519PrivateKeyToDer(privateKeyHex);
    const publicKeyDer = this._x25519PublicKeyToDer(publicKeyHex);

    const privateKey = crypto.createPrivateKey({ key: privateKeyDer, format: 'der', type: 'pkcs8' });
    const publicKey = crypto.createPublicKey({ key: publicKeyDer, format: 'der', type: 'spki' });

    return crypto.diffieHellman({ privateKey, publicKey });
  }

  /**
   * Convert an Ed25519 private key (hex) to its corresponding X25519 private
   * key (hex). Uses @noble/curves which implements the standard Signal/
   * XEdDSA mapping (SHA-512(seed)[0..32] with clamping per RFC 7748).
   *
   * Why this exists: our IDENTITY KEY in the registration protocol is
   * Ed25519 so it can sign signed-pre-keys (server validates this), but
   * X3DH's dh1/dh2 require X25519 DH. The two curves share the same
   * 32-byte byte length but use different math — passing raw Ed25519
   * bytes into X25519 DH produces an undefined, insecure "shared secret"
   * (the original bug shipped in v2.3.0).
   *
   * @param {string} ed25519PrivateKeyHex - 64-char hex (32-byte seed) OR
   *   128-char hex if it includes the public key suffix.
   * @returns {string} 64-char hex X25519 private key (clamped)
   */
  _ed25519PrivToX25519Priv(ed25519PrivateKeyHex) {
    const seed = Buffer.from(ed25519PrivateKeyHex, 'hex').subarray(0, 32);
    const x25519 = edwardsToMontgomeryPriv(seed);
    return Buffer.from(x25519).toString('hex');
  }

  /**
   * Convert an Ed25519 public key (hex) to its corresponding X25519 public
   * key (hex) via the Edwards→Montgomery birational map (RFC 7748). Used
   * to convert a peer's IDENTITY public key for X3DH's dh2.
   *
   * @param {string} ed25519PublicKeyHex - 64-char hex
   * @returns {string} 64-char hex X25519 public key
   */
  _ed25519PubToX25519Pub(ed25519PublicKeyHex) {
    const edPub = Buffer.from(ed25519PublicKeyHex, 'hex');
    const xPub = edwardsToMontgomeryPub(edPub);
    return Buffer.from(xPub).toString('hex');
  }

  /**
   * Perform X3DH key agreement (Signal Protocol)
   *
   * @param {string} identityPrivateKey - Our Ed25519 identity private key
   *   (the one generated by generateKeySet().privateKeys.identityKey).
   *   Internally converted to X25519 for the DH operations.
   * @param {string} ephemeralPrivateKey - Our ephemeral X25519 private key
   * @param {Object} responderBundle - Responder's key bundle from the
   *   server (`/v1/keys/bundle/:userId`). Contains:
   *     - identityKey:    Ed25519 hex (converted to X25519 for dh2)
   *     - signedPreKey:   X25519 hex (used directly)
   *     - oneTimePreKey:  X25519 hex, optional (used directly)
   * @returns {string} 64-char hex shared secret (32 bytes, HKDF-SHA-256)
   */
  computeX3DH(identityPrivateKey, ephemeralPrivateKey, responderBundle) {
    // X3DH requires X25519 for all four DH operations. Identity keys in our
    // protocol are Ed25519, so convert to the corresponding X25519 form
    // before doing DH. The signed pre-key and one-time pre-key are already
    // X25519 — no conversion needed.
    const ourIdentityX25519Priv = this._ed25519PrivToX25519Priv(identityPrivateKey);
    const theirIdentityX25519Pub = this._ed25519PubToX25519Pub(responderBundle.identityKey);

    const dh1 = this.x25519(ourIdentityX25519Priv, responderBundle.signedPreKey);
    const dh2 = this.x25519(ephemeralPrivateKey, theirIdentityX25519Pub);
    const dh3 = this.x25519(ephemeralPrivateKey, responderBundle.signedPreKey);

    let dhConcat = Buffer.concat([dh1, dh2, dh3]);

    if (responderBundle.oneTimePreKey) {
      const dh4 = this.x25519(ephemeralPrivateKey, responderBundle.oneTimePreKey);
      dhConcat = Buffer.concat([dhConcat, dh4]);
    }

    const sharedSecret = this.hkdf(dhConcat, 32, null, Buffer.from('AnchoraX3DH'));
    return sharedSecret.toString('hex');
  }

  // ==========================================
  // API METHODS (Network Calls)
  // ==========================================

  /**
   * Register public keys with the server
   */
  async registerKeys(userId, registrationPayload, options = {}) {
    const response = await this._client.client.post('/v1/keys/register', {
      userId,
      ...registrationPayload,
      deviceId: options.deviceId || undefined,
      deviceName: options.deviceName || undefined,
    });
    return response.data;
  }

  /**
   * Get another user's key bundle
   */
  async getBundle(userId) {
    const response = await this._client.client.get(`/v1/keys/bundle/${encodeURIComponent(userId)}`);
    return response.data;
  }

  /**
   * Rotate keys — generates new SPK and OPKs, sends to server
   */
  async rotateKeys(userId, identityPrivateKey, newOneTimePreKeyCount = 20) {
    const newSPK = this.generateX25519KeyPair();
    const newSPKId = `spk_${crypto.randomBytes(8).toString('hex')}`;
    const signature = this.sign(Buffer.from(newSPK.publicKey, 'hex'), identityPrivateKey);

    const newOPKs = [];
    const newOPKPairs = [];
    for (let i = 0; i < newOneTimePreKeyCount; i++) {
      const opk = this.generateX25519KeyPair();
      const opkId = `opk_${crypto.randomBytes(8).toString('hex')}`;
      newOPKs.push({ keyId: opkId, publicKey: opk.publicKey });
      newOPKPairs.push({ keyId: opkId, publicKey: opk.publicKey, privateKey: opk.privateKey });
    }

    const response = await this._client.client.post('/v1/keys/rotate', {
      userId,
      newSignedPreKey: {
        keyId: newSPKId,
        publicKey: newSPK.publicKey,
        signature,
      },
      newOneTimePreKeys: newOPKs,
    });

    return {
      newPrivateKeys: {
        signedPreKey: { keyId: newSPKId, privateKey: newSPK.privateKey },
        oneTimePreKeys: newOPKPairs,
      },
      serverResponse: response.data,
    };
  }

  /**
   * Backup private keys (encrypted with password using AES-256-GCM + simple key derivation)
   */
  async backup(userId, privateKeys, password) {
    if (!password || typeof password !== 'string' || password.length < 8) {
      throw new Error('Backup password must be at least 8 characters.');
    }

    const plaintext = JSON.stringify(privateKeys);
    const salt = crypto.randomBytes(16);
    const nonce = crypto.randomBytes(12);

    // Derive key from password using PBKDF2 (Argon2 would be used in production with argon2 package)
    const derivedKey = crypto.pbkdf2Sync(password, salt, 100000, 32, 'sha256');

    const cipher = crypto.createCipheriv('aes-256-gcm', derivedKey, nonce);
    let encrypted = cipher.update(plaintext, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const authTag = cipher.getAuthTag().toString('hex');

    const encryptedBundle = `${encrypted}:${authTag}`;
    const checksum = crypto.createHash('sha256').update(encryptedBundle).digest('hex');

    const response = await this._client.client.post('/v1/keys/backup', {
      userId,
      encryptedBundle,
      encryptionMetadata: {
        algorithm: 'pbkdf2+aes-256-gcm',
        argon2Params: { timeCost: 100000, memoryCost: 0, parallelism: 1 },
        nonce: nonce.toString('hex'),
        salt: salt.toString('hex'),
      },
      checksum,
    });

    return response.data;
  }

  /**
   * Recover private keys from backup
   */
  async recover(userId, password) {
    if (!password || typeof password !== 'string') {
      throw new Error('Password is required for recovery.');
    }

    const response = await this._client.client.post('/v1/keys/recover', { userId });
    const { encryptedBundle, encryptionMetadata } = response.data.data;

    const salt = Buffer.from(encryptionMetadata.salt, 'hex');
    const nonce = Buffer.from(encryptionMetadata.nonce, 'hex');
    const iterations = encryptionMetadata.argon2Params?.timeCost || 100000;

    const derivedKey = crypto.pbkdf2Sync(password, salt, iterations, 32, 'sha256');

    const [encryptedHex, authTagHex] = encryptedBundle.split(':');
    const decipher = crypto.createDecipheriv('aes-256-gcm', derivedKey, nonce);
    decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));

    let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
    decrypted += decipher.final('utf8');

    return JSON.parse(decrypted);
  }

  /**
   * Revoke keys
   */
  async revoke(userId, reason) {
    const response = await this._client.client.post('/v1/keys/revoke', { userId, reason });
    return response.data;
  }

  /**
   * Verify a user's key status
   */
  async verify(userId) {
    const response = await this._client.client.get(`/v1/keys/verify/${encodeURIComponent(userId)}`);
    return response.data;
  }

  /**
   * List keys
   */
  async list(options = {}) {
    const params = new URLSearchParams();
    if (options.status) params.append('status', options.status);
    if (options.page) params.append('page', options.page);
    if (options.limit) params.append('limit', options.limit);

    const response = await this._client.client.get(`/v1/keys/list?${params.toString()}`);
    return response.data;
  }

  /**
   * Establish shared secret with another user (full X3DH flow)
   */
  async establishSharedSecret(initiatorUserId, responderUserId, identityPrivateKey) {
    const ephemeral = this.generateX25519KeyPair();

    const response = await this._client.client.post('/v1/keys/shared-secret', {
      initiatorUserId,
      responderUserId,
      initiatorEphemeralKey: ephemeral.publicKey,
    });

    const bundle = response.data.data.responderBundle;

    const sharedSecret = this.computeX3DH(
      identityPrivateKey,
      ephemeral.privateKey,
      {
        identityKey: bundle.identityKey,
        signedPreKey: bundle.signedPreKey.publicKey,
        oneTimePreKey: bundle.oneTimePreKey?.publicKey || null,
      }
    );

    return {
      sessionId: response.data.data.sessionId,
      sharedSecret,
      ephemeralPublicKey: ephemeral.publicKey,
      expiresAt: response.data.data.expiresAt,
    };
  }

  /**
   * Get key audit log
   */
  async getAuditLog(options = {}) {
    const params = new URLSearchParams();
    if (options.userId) params.append('userId', options.userId);
    if (options.action) params.append('action', options.action);
    if (options.page) params.append('page', options.page);
    if (options.limit) params.append('limit', options.limit);

    const response = await this._client.client.get(`/v1/keys/audit?${params.toString()}`);
    return response.data;
  }

  // ==========================================
  // INTERNAL HELPERS
  // ==========================================

  /** @private */
  _generateX25519Node() {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('x25519', {
      publicKeyEncoding: { type: 'spki', format: 'der' },
      privateKeyEncoding: { type: 'pkcs8', format: 'der' },
    });
    // X25519 DER public key: 12-byte header + 32-byte key
    // X25519 DER private key: 16-byte header + 32-byte key
    return {
      publicKey: publicKey.subarray(-32).toString('hex'),
      privateKey: privateKey.subarray(-32).toString('hex'),
    };
  }

  /** @private */
  _generateEd25519Node() {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519', {
      publicKeyEncoding: { type: 'spki', format: 'der' },
      privateKeyEncoding: { type: 'pkcs8', format: 'der' },
    });
    // Ed25519 DER public key: 12-byte header + 32-byte key
    // Ed25519 DER private key: 16-byte header + 32-byte key
    return {
      publicKey: publicKey.subarray(-32).toString('hex'),
      privateKey: privateKey.subarray(-32).toString('hex'),
    };
  }

  /** @private - Wrap raw 32-byte X25519 private key in PKCS8 DER */
  _x25519PrivateKeyToDer(hexKey) {
    const raw = Buffer.from(hexKey, 'hex');
    // PKCS8 DER header for X25519 private key
    const header = Buffer.from('302e020100300506032b656e04220420', 'hex');
    return Buffer.concat([header, raw]);
  }

  /** @private - Wrap raw 32-byte X25519 public key in SPKI DER */
  _x25519PublicKeyToDer(hexKey) {
    const raw = Buffer.from(hexKey, 'hex');
    // SPKI DER header for X25519 public key
    const header = Buffer.from('302a300506032b656e032100', 'hex');
    return Buffer.concat([header, raw]);
  }

  /** @private - Wrap raw 32-byte Ed25519 private key in PKCS8 DER */
  _ed25519PrivateKeyToDer(hexKey) {
    const raw = Buffer.from(hexKey, 'hex');
    // PKCS8 DER header for Ed25519 private key
    const header = Buffer.from('302e020100300506032b657004220420', 'hex');
    return Buffer.concat([header, raw]);
  }

  /** @private */
  _generateX25519Browser() {
    throw new Error('Browser X25519 key generation requires tweetnacl. Install tweetnacl as a dependency.');
  }

  /** @private */
  _generateEd25519Browser() {
    throw new Error('Browser Ed25519 key generation requires tweetnacl. Install tweetnacl as a dependency.');
  }
}

module.exports = KeyManager;
