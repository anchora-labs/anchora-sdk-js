const { AnchoraClient } = require('../src/index');

// Encryption and tamper detection example
async function encryptionExample() {
  const anchora = new AnchoraClient({
    apiKey: process.env.ANCHORA_API_KEY || 'your-api-key',
    projectId: process.env.ANCHORA_PROJECT_ID || 'your-project-id'
  });

  try {
    // Sensitive data
    const sensitiveData = {
      patientId: 'P-12345',
      diagnosis: 'Type 2 Diabetes',
      medication: 'Metformin 500mg',
      doctorNotes: 'Patient responding well to treatment'
    };

    console.log('Original data:', sensitiveData);

    // 1. Generate encryption key
    console.log('\
1. Generating encryption key...');
    const encryptionKey = anchora.generateEncryptionKey(32);
    console.log('✓ Encryption key generated (length: 32)');

    // 2. Encrypt data
    console.log('\
2. Encrypting data...');
    const encryptedData = anchora.encrypt(sensitiveData, encryptionKey);
    console.log('✓ Data encrypted:', encryptedData.substring(0, 50) + '...');

    // 3. Compute hash of ORIGINAL data (not encrypted)
    console.log('\
3. Computing hash of original data...');
    const originalHash = anchora.computeHash(sensitiveData);
    console.log('✓ Original hash:', originalHash);

    // 4. Anchor with encryption
    console.log('\
4. Anchoring with encryption...');
    const anchorResult = await anchora.anchorWithEncryption(
      sensitiveData,
      encryptionKey,
      { metadata: { type: 'medical_record' } }
    );
    console.log('✓ Anchored:', {
      hash: anchorResult.hash,
      recordId: anchorResult.recordId
    });

    // Simulate storing in database
    const dbRecord = {
      patientId: 'P-12345',
      encryptedData: encryptedData,
      anchora_hash: originalHash,
      encryptionKey: encryptionKey // In production, store this securely!
    };

    console.log('\
5. Stored in database (encrypted)');

    // 6. Retrieve and decrypt
    console.log('\
6. Retrieving and decrypting...');
    const decryptedData = anchora.decrypt(
      dbRecord.encryptedData,
      dbRecord.encryptionKey
    );
    console.log('✓ Decrypted data:', decryptedData);

    // 7. Verify integrity (tamper detection)
    console.log('\
7. Verifying data integrity...');
    const computedHash = anchora.computeHash(decryptedData);
    const isTampered = computedHash !== dbRecord.anchora_hash;
    
    if (isTampered) {
      console.log('❌ DATA HAS BEEN TAMPERED WITH!');
    } else {
      console.log('✓ Data integrity verified - no tampering detected');
    }

    // 8. Demonstrate tamper detection
    console.log('\
8. Simulating data tampering...');
    const tamperedData = { ...decryptedData, diagnosis: 'MODIFIED' };
    const tamperedHash = anchora.computeHash(tamperedData);
    const isTamperedDetected = tamperedHash !== dbRecord.anchora_hash;
    
    console.log('✓ Tamper detection works:', isTamperedDetected ? 'TAMPERED!' : 'OK');

    // 9. Verify with decryption (all-in-one)
    console.log('\
9. Using verifyWithDecryption...');
    const verifyResult = await anchora.verifyWithDecryption(
      dbRecord.encryptedData,
      dbRecord.encryptionKey,
      dbRecord.anchora_hash
    );
    console.log('✓ Verification result:', {
      tampered: verifyResult.tampered,
      verified: verifyResult.verified
    });

  } catch (error) {
    console.error('Error:', error.message);
  }
}

// Run example
encryptionExample();
