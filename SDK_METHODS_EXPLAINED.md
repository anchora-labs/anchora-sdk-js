# SDK Methods Explained - 32 vs 22

## The Math Breakdown

```
Anchora API Endpoints:           22
SDK API Methods:              24 (covers all 22 endpoints)
SDK Utility Methods:           8 (client-side only)
─────────────────────────────────
Total SDK Methods:            32
```

---

## Why 24 SDK Methods for 22 API Endpoints?

### The 2 "Extra" Methods Explained:

The SDK has **24 methods** that call API endpoints, but the API only has **22 endpoints**. This is because **some API endpoints support multiple HTTP methods** (GET, PUT, DELETE on same path).

#### Example: `/v1/records/{recordId}` endpoint

**Single API Path, Multiple HTTP Methods:**
```yaml
# In swagger.yaml - ONE endpoint path:
/v1/records/{recordId}:
  get:        # Get record metadata
  delete:     # Delete record
```

**In SDK - TWO separate methods:**
```javascript
// Method 1: GET /v1/records/:id
await client.getRecord(recordId);

// Method 2: DELETE /v1/records/:id
await client.deleteRecord(recordId);
```

#### Example: `/v1/records/{recordId}/data` endpoint

**Single API Path, Multiple HTTP Methods:**
```yaml
# In swagger.yaml - ONE endpoint path:
/v1/records/{recordId}/data:
  get:        # Get plain data
  put:        # Update plain data
```

**In SDK - TWO separate methods:**
```javascript
// Method 1: GET /v1/records/:id/data
await client.getRecordData(recordId);

// Method 2: PUT /v1/records/:id/data
await client.updateRecordData(recordId, data);
```

---

## Detailed Mapping: 22 API Paths → 24 SDK Methods

### Paths with Single HTTP Method (20 paths → 20 methods)

| API Path | HTTP Method | SDK Method |
|----------|-------------|------------|
| `/v1/anchor/encrypted` | POST | `anchorEncrypted()` |
| `/v1/anchor/plain` | POST | `anchorPlain()` |
| `/v1/anchor/hash` | POST | `anchorHash()` |
| `/v1/anchor/secure` | POST | `anchorSecure()` |
| `/v1/records/{recordId}/decrypt` | POST | `decryptRecord()` |
| `/v1/records/{recordId}/mutable` | PUT | `updateMutableFields()` |
| `/v1/records/search` | POST | `searchRecords()` |
| `/v1/anchor` | POST | `anchor()` |
| `/v1/anchor/batch` | POST | `anchorBatch()` |
| `/v1/verify` | POST | `verify()` |
| `/v1/proof/{hash}` | GET | `getProof()` |
| `/v1/batch/{id}` | GET | `getBatch()` |
| `/v1/batches` | GET | `getBatches()` |
| `/v1/batches/{id}` | GET | `getBatchDetails()` |
| `/v1/webhooks` | GET | `getWebhooks()` |
| `/v1/webhooks/{id}/retry` | POST | `retryWebhook()` |
| `/v1/analytics` | GET | `getAnalytics()` |
| `/v1/analytics/summary` | GET | `getAnalyticsSummary()` |
| `/v1/rate-limit/status` | GET | `getRateLimitStatus()` |
| `/health` | GET | `getHealth()` |

**Subtotal: 20 paths → 20 SDK methods**

---

### Paths with Multiple HTTP Methods (2 paths → 4 methods)

#### Path 1: `/v1/records/{recordId}` (1 path → 2 methods)

| HTTP Method | SDK Method | What It Does |
|-------------|------------|--------------|
| GET | `getRecord()` | Get record metadata |
| DELETE | `deleteRecord()` | Delete record |

#### Path 2: `/v1/records/{recordId}/data` (1 path → 2 methods)

| HTTP Method | SDK Method | What It Does |
|-------------|------------|--------------|
| GET | `getRecordData()` | Get plain data |
| PUT | `updateRecordData()` | Update plain data |

**Subtotal: 2 paths → 4 SDK methods**

---

### Grand Total:
```
20 single-method paths  = 20 SDK methods
2 multi-method paths    = 4 SDK methods
─────────────────────────────────────────
22 API endpoint paths   = 24 SDK methods ✅
```

---

## The 8 Utility Methods - Client-Side Only

These methods **do NOT call the API**. They run **locally in your application** for performance and convenience.

### Why Not in Anchora API?

**Answer:** Because they don't need to be! These operations can be done on the client-side, which is:
- ✅ Faster (no network call)
- ✅ More secure (data never leaves your server)
- ✅ Reduces API load
- ✅ Works offline

---

## Utility Method #1-2: Hash Functions

### `computeHash(data)`
**What it does:** Computes SHA-256 hash of data locally

**Why not in API?** 
- You can hash data locally without sending it to the API
- Faster - no network latency
- More secure - data never leaves your server

**Use Case:**
```javascript
// Hash data locally before sending
const data = { userId: 'USER-123', email: 'user@example.com' };
const hash = client.computeHash(data);

console.log(hash);
// Output: "a1b2c3d4e5f6..." (64-character SHA-256 hash)

// Now send to API
await client.anchor(data);
```

---

### `verifyHash(data, expectedHash)`
**What it does:** Verifies if data matches a hash locally

**Why not in API?**
- No need to send data to API just to check hash
- Instant verification
- Can verify offline

**Use Case:**
```javascript
// Verify data hasn't been tampered with
const data = { userId: 'USER-123', email: 'user@example.com' };
const expectedHash = 'a1b2c3d4e5f6...';

const isValid = client.verifyHash(data, expectedHash);

if (isValid) {
  console.log('✅ Data is intact');
} else {
  console.log('❌ Data has been tampered with!');
}
```

---

## Utility Method #3-4: Encryption Functions

### `encrypt(data, encryptionKey)`
**What it does:** Encrypts data locally using AES-256-GCM

**Why not in API?**
- You might want to encrypt data BEFORE sending to API
- Pre-encrypt for additional security layer
- Encrypt for local storage

**Use Case:**
```javascript
// Encrypt data locally
const sensitiveData = { ssn: '123-45-6789', creditCard: '4532-****-1234' };
const encryptionKey = 'your-64-character-key';

const encrypted = await client.encrypt(sensitiveData, encryptionKey);

console.log(encrypted);
// Output:
{
  encrypted: 'a1b2c3...',
  iv: 'x1y2z3...',
  authTag: 'm1n2o3...',
  salt: 'p1q2r3...',
  iterations: 100000,
  algorithm: 'AES-256-GCM-PBKDF2'
}

// Store encrypted data locally or send to your own database
```

---

### `decrypt(encryptedData, encryptionKey, iv, authTag, salt, iterations)`
**What it does:** Decrypts data locally

**Why not in API?**
- Decrypt data that was encrypted locally
- No need to send encryption key to API
- Works with locally encrypted data

**Use Case:**
```javascript
// Decrypt locally encrypted data
const decrypted = await client.decrypt(
  encrypted.encrypted,
  encryptionKey,
  encrypted.iv,
  encrypted.authTag,
  encrypted.salt,
  encrypted.iterations
);

console.log(decrypted);
// Output: { ssn: '123-45-6789', creditCard: '4532-****-1234' }
```

---

## Utility Method #5-6: Key Management

### `generateEncryptionKey(length)`
**What it does:** Generates a random encryption key

**Why not in API?**
- Keys should be generated on YOUR server, not on the API
- Security best practice: Never let third-party generate your keys
- You control the key, you control the data

**Use Case:**
```javascript
// Generate a strong encryption key
const encryptionKey = client.generateEncryptionKey(64);

console.log(encryptionKey);
// Output: "aB3$xY9@qW5#..." (64 random characters)

// Store this key securely in your environment variables
process.env.ENCRYPTION_KEY = encryptionKey;
```

---

### `validateEncryptionKey(encryptionKey)`
**What it does:** Validates if an encryption key is strong enough

**Why not in API?**
- Validate keys locally before using them
- Prevent weak keys from being used
- No need to send key to API for validation

**Use Case:**
```javascript
// Validate key strength
const key = 'short';

try {
  client.validateEncryptionKey(key);
  console.log('✅ Key is valid');
} catch (error) {
  console.error('❌ Key is too weak:', error.message);
  // Error: Encryption key must be at least 32 characters
}

// Use strong key
const strongKey = client.generateEncryptionKey(64);
client.validateEncryptionKey(strongKey);  // ✅ Passes
```

---

## Utility Method #7-8: Helper Functions

### `anchorWithEncryption(data, encryptionKey, options)`
**What it does:** Convenience method that combines `encrypt()` + `anchor()`

**Why not in API?**
- This is just a wrapper around existing API calls
- Convenience for developers
- Reduces code duplication

**Use Case:**
```javascript
// Instead of:
const encrypted = await client.encrypt(data, key);
const result = await client.anchor(encrypted, { encrypt: true, encryptionKey: key });

// Use this:
const result = await client.anchorWithEncryption(data, key, options);
```

---

### `verifyWithDecryption(encryptedData, encryptionKey, iv, authTag, salt, iterations, expectedHash)`
**What it does:** Convenience method that combines `decrypt()` + `verify()` + `verifyHash()`

**Why not in API?**
- Wrapper around multiple operations
- Convenience for developers
- Validates data integrity in one call

**Use Case:**
```javascript
// Verify and decrypt in one call
const result = await client.verifyWithDecryption(
  encryptedData,
  encryptionKey,
  iv,
  authTag,
  salt,
  iterations,
  expectedHash
);

if (result.verified && !result.tampered) {
  console.log('✅ Data is verified and intact');
  console.log('Decrypted data:', result.decryptedData);
} else {
  console.log('❌ Data verification failed or tampered');
}
```

---

## Summary of 8 Utility Methods

| # | Method | Type | Why Client-Side |
|---|--------|------|-----------------|
| 1 | `computeHash()` | Hash | Faster, no network needed |
| 2 | `verifyHash()` | Hash | Instant verification |
| 3 | `encrypt()` | Crypto | Pre-encrypt before API |
| 4 | `decrypt()` | Crypto | Decrypt local data |
| 5 | `generateEncryptionKey()` | Key Mgmt | Security: generate your own keys |
| 6 | `validateEncryptionKey()` | Key Mgmt | Validate before use |
| 7 | `anchorWithEncryption()` | Helper | Convenience wrapper |
| 8 | `verifyWithDecryption()` | Helper | Convenience wrapper |

---

## Benefits of Client-Side Utilities

### 1. Performance ⚡
```javascript
// ❌ Slow - Network call to API
const hash = await apiCall('/compute-hash', { data });

// ✅ Fast - Local computation
const hash = client.computeHash(data);
```

### 2. Security 🔒
```javascript
// ❌ Less secure - Send key to API
const key = await apiCall('/generate-key');

// ✅ More secure - Generate locally
const key = client.generateEncryptionKey(64);
```

### 3. Offline Support 📴
```javascript
// ✅ Works without internet
const hash = client.computeHash(data);
const isValid = client.verifyHash(data, hash);
```

### 4. Reduced API Load 🚀
```javascript
// ✅ No API calls for common operations
const key = client.generateEncryptionKey(64);
client.validateEncryptionKey(key);
const hash = client.computeHash(data);
// All done locally, zero API calls!
```

---

## Complete Method Count

```
╔═══════════════════════════════════════════════════════════╗
║              SDK METHOD BREAKDOWN                         ║
╚═══════════════════════════════════════════════════════════╝

API Endpoint Paths:                    22
├─ Single HTTP method paths:           20 → 20 SDK methods
└─ Multiple HTTP method paths:          2 → 4 SDK methods
                                       ─────────────────────
SDK Methods calling API:               24 methods

Client-Side Utilities:
├─ Hash functions:                      2 methods
├─ Encryption functions:                2 methods
├─ Key management:                      2 methods
└─ Helper functions:                    2 methods
                                       ─────────────────────
SDK Utility Methods:                    8 methods

═══════════════════════════════════════════════════════════
TOTAL SDK METHODS:                     32 methods
═══════════════════════════════════════════════════════════
```

---

## Why This Design is Better

### Traditional Approach (Bad):
```javascript
// ❌ Everything requires API call
await api.computeHash(data);        // Network call
await api.validateKey(key);         // Network call
await api.generateKey();            // Network call
await api.verifyHash(data, hash);   // Network call

// Result: Slow, expensive, requires internet
```

### Anchora SDK Approach (Good):
```javascript
// ✅ Local operations are local
const hash = client.computeHash(data);           // Local
client.validateEncryptionKey(key);               // Local
const key = client.generateEncryptionKey(64);    // Local
const isValid = client.verifyHash(data, hash);   // Local

// ✅ Only API operations call API
await client.anchorEncrypted(data, key, options);  // API call
await client.getRecord(recordId);                  // API call

// Result: Fast, efficient, works offline when possible
```

---

## Conclusion

### The 2 "Extra" Methods:
- ✅ Not really extra - just multiple HTTP methods on same path
- ✅ Better developer experience (separate methods for GET/PUT/DELETE)
- ✅ Clearer API usage

### The 8 Utility Methods:
- ✅ Client-side only (don't call API)
- ✅ Faster and more secure
- ✅ Reduce API load
- ✅ Work offline
- ✅ Follow security best practices

### Final Count:
```
22 API paths = 24 SDK API methods + 8 utility methods = 32 total methods ✅
```

**All 22 Anchora API endpoints are covered!**

---

**Date:** 2025-12-28  
**SDK Version:** 2.0.0  
**Author:** SIYA AI Assistant
