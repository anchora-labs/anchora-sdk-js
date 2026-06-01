# Anchora SDK - Encryption Guide

## Overview

Anchora SDK provides **industrial-grade encryption** using PBKDF2 + AES-256-GCM, matching the security standards of the Anchora API.

## Security Features

- ✅ **PBKDF2 Key Derivation** - 100,000 iterations (NIST approved)
- ✅ **AES-256-GCM** - Authenticated encryption (FIPS 140-2 compliant)
- ✅ **Random Salt** - Unique per encryption (prevents rainbow tables)
- ✅ **Random IV** - Unique per encryption (prevents pattern attacks)
- ✅ **32 Character Minimum** - Strong key length requirement
- ✅ **Cross-Platform** - Works in Node.js and browsers
- ✅ **Zero-Knowledge** - Server never stores encryption keys

## Two Encryption Options

### Option 1: Server-Side Encryption (Recommended)

The SDK sends your data + encryption key to the Anchora API, which encrypts it server-side using PBKDF2.

**Advantages:**
- Simpler code
- Anchora API handles encryption complexity
- Automatic salt/IV generation
- Hash computed on original data (for verification)

**Use Case:** Most applications

```javascript
const { AnchoraClient } = require('@anchora/sdk');

const anchora = new AnchoraClient({
  apiKey: 'dcp_live_...',
  projectId: 'proj_...'
});

// Anchor with server-side encryption
const result = await anchora.anchor(
  {
    patientId: 'P-12345',
    diagnosis: 'Type 2 Diabetes',
    medication: 'Metformin 500mg'
  },
  {
    encrypt: true,
    encryptionKey: 'super-secure-key-32-chars-minimum-here'
  }
);

console.log('Anchored:', result.hash);
console.log('Encrypted:', result.encrypted); // true
console.log('Algorithm:', result.encryptionAlgorithm); // AES-256-GCM-PBKDF2
```

### Option 2: Client-Side Encryption (Advanced)

You encrypt data locally before sending to the Anchora API.

**Advantages:**
- Key never leaves your environment
- Maximum privacy
- Full control over encryption

**Use Case:** High-security applications, compliance requirements

```javascript
const { AnchoraClient } = require('@anchora/sdk');

const anchora = new AnchoraClient({
  apiKey: 'dcp_live_...',
  projectId: 'proj_...'
});

const sensitiveData = {
  ssn: '123-45-6789',
  creditCard: '4111-1111-1111-1111'
};

// Generate a strong encryption key
const encryptionKey = anchora.generateEncryptionKey(32);

// Encrypt data locally
const encrypted = await anchora.encrypt(sensitiveData, encryptionKey);

console.log('Encrypted:', encrypted);
// {
//   encrypted: 'a3f2b1c4...',
//   iv: 'f28d7b7e...',
//   authTag: 'c3622a33...',
//   salt: '990fd768...',
//   iterations: 100000,
//   algorithm: 'AES-256-GCM-PBKDF2'
// }

// Store encrypted data in YOUR database
await db.patients.insertOne({
  patientId: 'P-12345',
  encryptedData: encrypted.encrypted,
  iv: encrypted.iv,
  authTag: encrypted.authTag,
  salt: encrypted.salt,
  iterations: encrypted.iterations
});

// Anchor ORIGINAL data to blockchain (for hash verification)
const result = await anchora.anchor(sensitiveData);

// Store hash with encrypted data
await db.patients.updateOne(
  { patientId: 'P-12345' },
  { $set: { anchora_hash: result.hash } }
);

// Later: Decrypt and verify
const record = await db.patients.findOne({ patientId: 'P-12345' });

const decrypted = await anchora.decrypt(
  record.encryptedData,
  encryptionKey,
  record.iv,
  record.authTag,
  record.salt,
  record.iterations
);

// Verify data integrity
const isValid = anchora.verifyHash(decrypted, record.anchora_hash);

if (!isValid) {
  console.error('DATA TAMPERED!');
} else {
  console.log('Data verified:', decrypted);
}
```

## API Reference

### anchor(data, options)

Anchor data with optional server-side encryption.

```javascript
const result = await anchora.anchor(data, {
  encrypt: true,              // Enable encryption
  encryptionKey: 'key...',    // Min 32 characters
  metadata: { type: 'medical' },
  webhookUrl: 'https://...'
});
```

**Parameters:**
- `data` (Object|string) - Data to anchor
- `options.encrypt` (boolean) - Enable server-side encryption
- `options.encryptionKey` (string) - Encryption key (min 32 chars)
- `options.metadata` (Object) - Optional metadata
- `options.webhookUrl` (string) - Optional webhook URL

**Returns:**
```javascript
{
  success: true,
  hash: '3a7bd3e2...',
  recordId: 'rec_...',
  encrypted: true,
  encryptionAlgorithm: 'AES-256-GCM-PBKDF2',
  status: 'QUEUED'
}
```

### encrypt(data, encryptionKey)

Encrypt data locally using PBKDF2 + AES-256-GCM.

```javascript
const encrypted = await anchora.encrypt(data, encryptionKey);
```

**Parameters:**
- `data` (Object|string) - Data to encrypt
- `encryptionKey` (string) - Encryption key (min 32 chars)

**Returns:**
```javascript
{
  encrypted: 'a3f2b1c4...',    // Encrypted data (hex)
  iv: 'f28d7b7e...',           // Initialization vector (hex)
  authTag: 'c3622a33...',      // Authentication tag (hex)
  salt: '990fd768...',         // Salt for PBKDF2 (hex)
  iterations: 100000,          // PBKDF2 iterations
  algorithm: 'AES-256-GCM-PBKDF2'
}
```

### decrypt(encryptedData, encryptionKey, iv, authTag, salt, iterations)

Decrypt data using PBKDF2 + AES-256-GCM.

```javascript
const decrypted = await anchora.decrypt(
  encrypted,
  encryptionKey,
  iv,
  authTag,
  salt,
  iterations
);
```

**Parameters:**
- `encryptedData` (string) - Encrypted data (hex)
- `encryptionKey` (string) - Encryption key
- `iv` (string) - Initialization vector (hex)
- `authTag` (string) - Authentication tag (hex)
- `salt` (string) - Salt used for PBKDF2 (hex)
- `iterations` (number) - PBKDF2 iterations (default: 100000)

**Returns:** Decrypted data (Object or string)

### generateEncryptionKey(length)

Generate a cryptographically secure random key.

```javascript
const key = anchora.generateEncryptionKey(32);
// Returns: 'aB3$xY9@kL2#mN5!...' (32 characters)
```

**Parameters:**
- `length` (number) - Key length (default: 32, min: 32)

**Returns:** Random encryption key (string)

### validateEncryptionKey(encryptionKey)

Validate encryption key meets security requirements.

```javascript
try {
  anchora.validateEncryptionKey('short');
} catch (error) {
  console.error(error.message);
  // 'Encryption key must be at least 32 characters for security'
}
```

**Parameters:**
- `encryptionKey` (string) - Key to validate

**Throws:** ValidationError if key is invalid

## Complete Examples

### Healthcare Records with Encryption

```javascript
const { AnchoraClient } = require('@anchora/sdk');

const anchora = new AnchoraClient({
  apiKey: process.env.ANCHORA_API_KEY,
  projectId: process.env.ANCHORA_PROJECT_ID
});

// Create patient record
const patientData = {
  patientId: 'P-12345',
  name: 'John Doe',
  ssn: '123-45-6789',
  diagnosis: 'Type 2 Diabetes',
  medication: 'Metformin 500mg',
  timestamp: new Date().toISOString()
};

// Generate encryption key (store securely!)
const encryptionKey = anchora.generateEncryptionKey(32);

// Anchor with server-side encryption
const result = await anchora.anchor(patientData, {
  encrypt: true,
  encryptionKey: encryptionKey,
  metadata: {
    type: 'medical_record',
    facility: 'General Hospital'
  }
});

// Store in your database
await db.patients.insertOne({
  patientId: 'P-12345',
  anchora_hash: result.hash,
  anchora_recordId: result.recordId,
  encryptionKey: encryptionKey, // Store in secure vault (AWS KMS, Azure Key Vault)
  createdAt: new Date()
});

console.log('Patient record anchored securely');
console.log('Hash:', result.hash);
console.log('Encrypted:', result.encrypted);
```

### Financial Transactions with Client-Side Encryption

```javascript
const transaction = {
  transactionId: 'TXN-98765',
  amount: 50000.00,
  accountNumber: '1234567890',
  routingNumber: '987654321',
  timestamp: new Date().toISOString()
};

// Encrypt locally
const encryptionKey = anchora.generateEncryptionKey(32);
const encrypted = await anchora.encrypt(transaction, encryptionKey);

// Store encrypted data in YOUR database
await db.transactions.insertOne({
  transactionId: 'TXN-98765',
  encryptedData: encrypted.encrypted,
  encryptionMetadata: {
    iv: encrypted.iv,
    authTag: encrypted.authTag,
    salt: encrypted.salt,
    iterations: encrypted.iterations
  }
});

// Anchor original data to blockchain
const result = await anchora.anchor(transaction);

// Store proof
await db.transactions.updateOne(
  { transactionId: 'TXN-98765' },
  { $set: { anchora_hash: result.hash } }
);

// Later: Retrieve and verify
const record = await db.transactions.findOne({ transactionId: 'TXN-98765' });

const decrypted = await anchora.decrypt(
  record.encryptedData,
  encryptionKey,
  record.encryptionMetadata.iv,
  record.encryptionMetadata.authTag,
  record.encryptionMetadata.salt,
  record.encryptionMetadata.iterations
);

// Verify integrity
const verification = await anchora.verify(decrypted);

if (!verification.verified) {
  console.error('Transaction data has been tampered!');
} else {
  console.log('Transaction verified:', decrypted);
}
```

## Security Best Practices

### 1. Key Management

**DO:**
- ✅ Use `generateEncryptionKey()` for strong random keys
- ✅ Store keys in secure vaults (AWS KMS, Azure Key Vault, HashiCorp Vault)
- ✅ Use environment variables for keys (never hardcode)
- ✅ Rotate keys periodically
- ✅ Use different keys per user/tenant

**DON'T:**
- ❌ Store keys in plain text in database
- ❌ Hardcode keys in source code
- ❌ Commit keys to version control
- ❌ Use weak keys (< 32 characters)
- ❌ Reuse keys across environments

### 2. Encryption Strategy

**Server-Side Encryption (Option 1):**
```javascript
// Good for: Most applications
await anchora.anchor(data, {
  encrypt: true,
  encryptionKey: process.env.ENCRYPTION_KEY
});
```

**Client-Side Encryption (Option 2):**
```javascript
// Good for: High-security, compliance, zero-trust
const encrypted = await anchora.encrypt(data, key);
// Store encrypted data in YOUR database
// Anchor original data for verification
```

### 3. Error Handling

```javascript
const { ValidationError, AnchoraError } = require('@anchora/sdk');

try {
  await anchora.anchor(data, {
    encrypt: true,
    encryptionKey: 'short' // Too short!
  });
} catch (error) {
  if (error instanceof ValidationError) {
    console.error('Invalid key:', error.message);
    // 'Encryption key must be at least 32 characters for security'
  } else {
    console.error('Unexpected error:', error);
  }
}
```

### 4. Verification Workflow

```javascript
// 1. Anchor with encryption
const result = await anchora.anchor(data, {
  encrypt: true,
  encryptionKey: key
});

// 2. Store hash
await db.save({ hash: result.hash });

// 3. Later: Verify data integrity
const verification = await anchora.verify(data);

if (!verification.verified) {
  console.error('DATA TAMPERED!');
  // Alert security team
  // Lock account
  // Audit trail
}
```

## Browser Support

The SDK automatically detects the environment and uses:
- **Node.js:** `crypto` module (PBKDF2)
- **Browser:** Web Crypto API (PBKDF2)

Both implementations are **100% compatible** and produce identical results.

```javascript
// Works in Node.js
const encrypted = await anchora.encrypt(data, key);

// Also works in browser
const encrypted = await anchora.encrypt(data, key);

// Same output format!
```

## Compliance

Anchora SDK encryption meets these standards:

- ✅ **NIST** - AES-256-GCM, PBKDF2, SHA-256
- ✅ **FIPS 140-2** - Approved algorithms
- ✅ **OWASP** - Secure key derivation, random IV/salt
- ✅ **GDPR** - Data encryption at rest and in transit
- ✅ **HIPAA** - PHI encryption requirements
- ✅ **PCI DSS** - Cardholder data encryption

## Performance

### PBKDF2 Iterations

**100,000 iterations** provides strong security:
- Encryption: ~100ms per operation
- Decryption: ~100ms per operation
- Brute-force: 100,000x slower

### Benchmarks

```
encrypt():  ~100ms (100k iterations)
decrypt():  ~100ms (100k iterations)
generateKey(): <1ms
```

**Recommendation:** Encrypt during write operations (not time-critical). Cache decrypted data in memory for read-heavy workloads.

## Troubleshooting

### "Encryption key must be at least 32 characters"

**Solution:** Use `generateEncryptionKey(32)` or ensure your key is 32+ characters.

```javascript
const key = anchora.generateEncryptionKey(32); // ✅ Correct
const key = 'short'; // ❌ Too short
```

### "Decryption failed - invalid key or corrupted data"

**Causes:**
1. Wrong encryption key
2. Corrupted encrypted data
3. Missing salt/IV/authTag
4. Data tampered with

**Solution:** Verify you're using the correct key and all metadata (iv, authTag, salt).

### "No crypto implementation available"

**Cause:** Running in unsupported environment

**Solution:** Use Node.js v14+ or modern browser with Web Crypto API

## Support

- Website: https://www.anchora.co.in
- GitHub: https://github.com/anchora-labs/anchora-sdk-js
- GitHub: https://github.com/anchora/sdk
- Email: vigneshwaran.bs@anchora.co.in

## License

MIT License
