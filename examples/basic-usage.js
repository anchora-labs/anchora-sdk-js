const { AnchoraClient } = require('../src/index');

// Basic usage example
async function basicExample() {
  // Initialize client
  const anchora = new AnchoraClient({
    apiKey: process.env.ANCHORA_API_KEY || 'your-api-key',
    projectId: process.env.ANCHORA_PROJECT_ID || 'your-project-id'
  });

  try {
    // 1. Anchor data
    console.log('1. Anchoring data...');
    const data = {
      orderId: 'ORD-12345',
      userId: 'user-123',
      total: 999.99,
      timestamp: Date.now()
    };

    const anchorResult = await anchora.anchor(data, {
      metadata: { source: 'example-app' }
    });

    console.log('✓ Data anchored:', {
      hash: anchorResult.hash,
      recordId: anchorResult.recordId,
      status: anchorResult.status
    });

    // 2. Compute hash manually
    console.log('\
2. Computing hash...');
    const hash = anchora.computeHash(data);
    console.log('✓ Hash computed:', hash);

    // 3. Verify hash matches
    console.log('\
3. Verifying hash...');
    const isValid = anchora.verifyHash(data, hash);
    console.log('✓ Hash valid:', isValid);

    // 4. Verify data on blockchain (wait a bit for anchoring)
    console.log('\
4. Verifying on blockchain...');
    console.log('(Note: This may take a few seconds for the batch to be anchored)');
    
    setTimeout(async () => {
      try {
        const verifyResult = await anchora.verify(data);
        console.log('✓ Verification result:', {
          verified: verifyResult.verified,
          blockNumber: verifyResult.blockNumber,
          batchId: verifyResult.batchId
        });
      } catch (error) {
        console.log('⚠ Verification pending (batch not yet anchored)');
      }
    }, 5000);

  } catch (error) {
    console.error('Error:', error.message);
  }
}

// Run example
basicExample();
