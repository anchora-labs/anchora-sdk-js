# Developer Notes - Anchora SDK v2.0

## Important Implementation Details

### 1. Decrypted Data Structure 🔐

When you decrypt a record created with field classification, the data is returned **separated** into mutable and immutable:

```javascript
const result = await client.decryptRecord(recordId, encryptionKey);

console.log(result.data);
// Output:
{
  mutable: {
    balance: 1000.50,
    age: 30
  },
  immutable: {
    userId: "USER-123",
    email: "user@example.com",
    name: "John Doe"
  }
}
```

**How to Access:**
```javascript
// Access immutable fields
const userId = result.data.immutable.userId;
const email = result.data.immutable.email;

// Access mutable fields
const balance = result.data.mutable.balance;
const age = result.data.mutable.age;

// Or merge them if needed
const fullData = {
  ...result.data.immutable,
  ...result.data.mutable
};
```

---

### 2. Field Classification is Permanent 🔒

Once you mark a field as immutable during creation, **you cannot change it later**:

```javascript
// ✅ CREATION - Set field classification
await client.anchorEncrypted(
  {
    userId: 'USER-123',
    email: 'user@example.com',
    balance: 1000.00
  },
  encryptionKey,
  {
    mutableFields: ['balance'],           // Can be updated
    immutableFields: ['userId', 'email']  // LOCKED FOREVER ⚠️
  }
);

// ✅ UPDATE - This works (mutable field)
await client.updateMutableFields(recordId, {
  balance: 2000.00  // ✅ OK - marked as mutable
}, encryptionKey);

// ❌ UPDATE - This fails (immutable field)
await client.updateMutableFields(recordId, {
  userId: 'NEW-USER-ID'  // ❌ ERROR - marked as immutable
}, encryptionKey);
// Error: Cannot update immutable field: userId
```

**Best Practice:** Think carefully about which fields should be mutable vs immutable **before** creating the record!

---

### 3. Update Plain Records - Only Mutable Fields

When updating plain records with `updateRecordData()`, you can **only update mutable fields**:

```javascript
// Creation
await client.anchorPlain(
  {
    productId: 'PROD-123',
    name: 'Widget',
    price: 99.99,
    stock: 100
  },
  {
    mutableFields: ['price', 'stock'],
    immutableFields: ['productId', 'name']
  }
);

// ✅ Update - Only mutable fields
await client.updateRecordData(recordId, {
  price: 149.99,  // ✅ OK
  stock: 50       // ✅ OK
});

// ❌ Update - Including immutable fields
await client.updateRecordData(recordId, {
  productId: 'PROD-456',  // ❌ ERROR
  name: 'New Widget',     // ❌ ERROR
  price: 149.99,
  stock: 50
});
// Error: Cannot update immutable fields: productId, name
```

---

### 4. Search Returns Field Hashes

Privacy-preserving search works by hashing the search value and comparing with stored field hashes:

```javascript
// Creation with hash field
await client.anchorEncrypted(
  {
    userId: 'USER-123',
    email: 'user@example.com',
    ssn: '123-45-6789'
  },
  encryptionKey,
  {
    hashFields: ['email', 'ssn']  // These fields can be searched
  }
);

// Search by field hash
const results = await client.searchRecords('email', 'user@example.com');

// Results contain record IDs, not the actual data
console.log(results.results);
// Output:
[
  {
    recordId: '507f1f77bcf86cd799439011',
    hash: 'abc123...',
    collection: 'users',
    createdAt: '2025-12-28T10:30:00.000Z'
  }
]

// To get actual data, decrypt the record
const record = await client.decryptRecord(results.results[0].recordId, encryptionKey);
```

**Important:** 
- Only fields marked as `hashFields` can be searched
- Search does NOT expose encrypted data
- You must decrypt records separately to see the data

---

### 5. GDPR-Compliant Deletion Types

Three deletion types for different compliance needs:

```javascript
// 1. Soft Delete - Mark as deleted, keep all data
await client.deleteRecord(recordId, {
  deletionType: 'soft',
  reason: 'User deactivated account'
});
// Result: Record marked as deleted, but data is still in database
// Can be recovered if needed

// 2. Hard Delete - Remove data, keep metadata
await client.deleteRecord(recordId, {
  deletionType: 'hard',
  reason: 'Data retention policy (90 days)'
});
// Result: Encrypted data removed, metadata kept for audit
// Cannot be recovered

// 3. Complete Delete - Remove everything
await client.deleteRecord(recordId, {
  deletionType: 'complete',
  reason: 'GDPR right to be forgotten'
});
// Result: Complete removal from database
// Cannot be recovered
```

---

### 6. Version History for Audit Trails

Enable version history to track all changes:

```javascript
// Create with version history enabled
await client.anchorEncrypted(data, key, {
  mutableFields: ['balance'],
  immutableFields: ['userId'],
  createVersion: true  // ✅ Enable version history
});

// Update with version tracking
await client.updateMutableFields(recordId, {
  balance: 2000.00
}, key, {
  createVersion: true  // ✅ Creates version 2
});

// Another update
await client.updateMutableFields(recordId, {
  balance: 3000.00
}, key, {
  createVersion: true  // ✅ Creates version 3
});

// Get record to see version
const record = await client.getRecord(recordId);
console.log(record.record.version);  // Output: 3

// Version history is stored in record.versionHistory array
```

---

### 7. Compliance Levels for Regulated Industries

Use appropriate compliance levels for your industry:

```javascript
// Healthcare (HIPAA)
await client.anchorSecure(patientData, key, {
  complianceLevel: 'HIPAA',
  mutableFields: ['diagnosis', 'medication'],
  immutableFields: ['patientId', 'ssn']
});

// Finance (PCI-DSS)
await client.anchorSecure(paymentData, key, {
  complianceLevel: 'PCI-DSS',
  mutableFields: ['balance'],
  immutableFields: ['cardNumber', 'cvv']
});

// General Data Protection (GDPR)
await client.anchorSecure(userData, key, {
  complianceLevel: 'GDPR',
  mutableFields: ['preferences'],
  immutableFields: ['userId', 'email']
});

// Enterprise (SOC2)
await client.anchorSecure(enterpriseData, key, {
  complianceLevel: 'SOC2',
  mutableFields: ['status'],
  immutableFields: ['contractId']
});
```

---

### 8. Rate Limiting

Check your rate limit status to avoid hitting limits:

```javascript
const status = await client.getRateLimitStatus();

console.log(status.rateLimit);
// Output:
{
  limit: 10000,
  remaining: 9850,
  reset: '2025-12-28T11:00:00.000Z',
  window: '1 hour'
}

// Check before making bulk operations
if (status.rateLimit.remaining < 100) {
  console.warn('Approaching rate limit!');
  // Wait or reduce request rate
}
```

---

### 9. Error Handling Best Practices

```javascript
const {
  ValidationError,
  AuthenticationError,
  NetworkError,
  VerificationError
} = require('@anchora/sdk');

try {
  await client.anchorEncrypted(data, key, options);
} catch (error) {
  if (error instanceof ValidationError) {
    // Handle validation errors (bad input)
    console.error('Validation error:', error.message);
    // Show user-friendly error message
  } else if (error instanceof AuthenticationError) {
    // Handle auth errors (invalid API key)
    console.error('Authentication error:', error.message);
    // Refresh API key or show login prompt
  } else if (error instanceof NetworkError) {
    // Handle network errors (API unreachable)
    console.error('Network error:', error.message);
    // Retry with exponential backoff
  } else {
    // Handle unknown errors
    console.error('Unknown error:', error.message);
    // Log to error tracking service
  }
}
```

---

### 10. TypeScript Usage

Full TypeScript support with proper types:

```typescript
import AnchoraClient, {
  HybridAnchorOptions,
  HybridAnchorResult,
  RecordResult,
  DecryptRecordResult
} from '@anchora/sdk';

const client = new AnchoraClient({
  apiKey: process.env.ANCHORA_API_KEY!,
  baseURL: 'https://api.anchora.co.in'
});

// TypeScript knows the structure
const options: HybridAnchorOptions = {
  mutableFields: ['balance'],
  immutableFields: ['userId', 'email'],
  hashFields: ['email'],
  collection: 'users',
  createVersion: true
};

const result: HybridAnchorResult = await client.anchorEncrypted(
  data,
  encryptionKey,
  options
);

// TypeScript autocomplete works
console.log(result.recordId);
console.log(result.fieldInfo.mutableFields);
```

---

## Common Patterns

### Pattern 1: User Registration with Updates

```javascript
// 1. Register user with encrypted data
const createResult = await client.anchorEncrypted(
  {
    userId: 'USER-123',
    email: 'user@example.com',
    name: 'John Doe',
    balance: 0,
    status: 'active'
  },
  encryptionKey,
  {
    mutableFields: ['balance', 'status'],
    immutableFields: ['userId', 'email', 'name'],
    hashFields: ['email'],
    collection: 'users',
    createVersion: true
  }
);

// 2. Search for user by email
const searchResult = await client.searchRecords('email', 'user@example.com');
const recordId = searchResult.results[0].recordId;

// 3. Update user balance
await client.updateMutableFields(recordId, {
  balance: 1000.00
}, encryptionKey, {
  createVersion: true
});

// 4. Get user data
const userData = await client.decryptRecord(recordId, encryptionKey);
const balance = userData.data.mutable.balance;
```

---

### Pattern 2: GDPR Compliance Workflow

```javascript
// 1. User requests data deletion
const recordId = await findUserRecord(email);

// 2. Check if user has active services
const record = await client.getRecord(recordId);
if (record.record.status === 'active') {
  throw new Error('Cannot delete active user');
}

// 3. Perform GDPR-compliant deletion
await client.deleteRecord(recordId, {
  deletionType: 'complete',
  reason: 'GDPR right to be forgotten - User request'
});

// 4. Log deletion for audit
console.log(`User data deleted: ${email} at ${new Date().toISOString()}`);
```

---

### Pattern 3: Healthcare Records with Audit Trail

```javascript
// 1. Create patient record
const createResult = await client.anchorSecure(
  {
    patientId: 'PAT-123',
    ssn: '123-45-6789',
    diagnosis: 'Initial diagnosis',
    medication: 'Initial medication',
    lastVisit: new Date().toISOString()
  },
  encryptionKey,
  {
    mutableFields: ['diagnosis', 'medication', 'lastVisit'],
    immutableFields: ['patientId', 'ssn'],
    hashFields: ['ssn'],
    complianceLevel: 'HIPAA',
    collection: 'patients',
    createVersion: true
  }
);

// 2. Update diagnosis (creates version 2)
await client.updateMutableFields(createResult.recordId, {
  diagnosis: 'Updated diagnosis',
  lastVisit: new Date().toISOString()
}, encryptionKey, {
  createVersion: true
});

// 3. Update medication (creates version 3)
await client.updateMutableFields(createResult.recordId, {
  medication: 'New medication',
  lastVisit: new Date().toISOString()
}, encryptionKey, {
  createVersion: true
});

// 4. Get record with version history
const record = await client.getRecord(createResult.recordId);
console.log(`Current version: ${record.record.version}`);
console.log(`Version history: ${record.record.versionHistory.length} versions`);
```

---

## Testing Tips

### 1. Use Unique IDs for Tests
```javascript
const TEST_RUN_ID = Date.now();
const userId = `USER-${TEST_RUN_ID}`;
const email = `user.${TEST_RUN_ID}@example.com`;
```

### 2. Clean Up After Tests
```javascript
// Delete test records
await client.deleteRecord(recordId, {
  deletionType: 'complete',
  reason: 'Test cleanup'
});
```

### 3. Handle Async Properly
```javascript
// ✅ Good - Proper async/await
const result = await client.anchorEncrypted(data, key, options);
console.log(result.recordId);

// ❌ Bad - Missing await
const result = client.anchorEncrypted(data, key, options);
console.log(result.recordId);  // undefined!
```

---

## Performance Tips

### 1. Batch Operations
```javascript
// ✅ Good - Use batch anchoring
await client.anchorBatch(records, options);

// ❌ Bad - Individual requests
for (const record of records) {
  await client.anchor(record, options);
}
```

### 2. Reuse Encryption Keys
```javascript
// ✅ Good - Generate once, reuse
const encryptionKey = client.generateEncryptionKey(64);
// Use same key for related records

// ❌ Bad - Generate for each record
const key1 = client.generateEncryptionKey(64);
const key2 = client.generateEncryptionKey(64);
const key3 = client.generateEncryptionKey(64);
```

### 3. Cache Search Results
```javascript
// ✅ Good - Cache search results
const cache = new Map();
const cacheKey = `email:${email}`;
if (cache.has(cacheKey)) {
  return cache.get(cacheKey);
}
const results = await client.searchRecords('email', email);
cache.set(cacheKey, results);
```

---

## Security Best Practices

1. **Never hardcode encryption keys**
2. **Store keys in environment variables or secrets manager**
3. **Rotate keys regularly**
4. **Use appropriate compliance levels**
5. **Enable version history for audit trails**
6. **Implement proper error handling**
7. **Validate input before anchoring**
8. **Use HTTPS in production**

---

## Support

- **Documentation:** `/sdk/HYBRID_API_GUIDE.md`
- **GitHub:** https://github.com/VigneshwaranBS/anchora_vaas
- **Issues:** https://github.com/VigneshwaranBS/anchora_vaas/issues

---

**Last Updated: January 2026**
**SDK Version:** 2.0.0
