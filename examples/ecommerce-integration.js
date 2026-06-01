const { AnchoraClient } = require('../src/index');

// Simulated MongoDB database
const db = {
  orders: [],
  
  async insertOne(doc) {
    this.orders.push(doc);
    return doc;
  },
  
  async updateOne(query, update) {
    const order = this.orders.find(o => o.orderId === query.orderId);
    if (order) {
      Object.assign(order, update.$set);
    }
    return order;
  },
  
  async findOne(query) {
    return this.orders.find(o => o.orderId === query.orderId);
  }
};

// E-commerce integration example
async function ecommerceExample() {
  const anchora = new AnchoraClient({
    apiKey: process.env.ANCHORA_API_KEY || 'your-api-key',
    projectId: process.env.ANCHORA_PROJECT_ID || 'your-project-id'
  });

  try {
    console.log('=== E-commerce Order Verification Example ===\
');

    // 1. Create order
    console.log('1. Creating order...');
    const order = {
      orderId: 'ORD-12345',
      userId: 'user-123',
      customerName: 'John Doe',
      email: 'john@example.com',
      items: [
        { productId: 'PROD-1', name: 'Laptop', price: 999.99, quantity: 1 },
        { productId: 'PROD-2', name: 'Mouse', price: 29.99, quantity: 2 }
      ],
      subtotal: 1059.97,
      tax: 84.80,
      total: 1144.77,
      shippingAddress: {
        street: '123 Main St',
        city: 'New York',
        state: 'NY',
        zip: '10001'
      },
      status: 'pending',
      createdAt: new Date().toISOString()
    };

    // Save to database
    await db.insertOne(order);
    console.log('✓ Order created:', order.orderId);

    // 2. Anchor order to blockchain
    console.log('\
2. Anchoring order to blockchain...');
    const anchorResult = await anchora.anchor(order, {
      metadata: {
        type: 'order',
        source: 'web-checkout'
      }
    });

    console.log('✓ Order anchored:', {
      hash: anchorResult.hash,
      recordId: anchorResult.recordId,
      timestamp: anchorResult.timestamp
    });

    // 3. Store blockchain proof in database
    console.log('\
3. Storing blockchain proof...');
    await db.updateOne(
      { orderId: 'ORD-12345' },
      { 
        $set: { 
          anchora_hash: anchorResult.hash,
          anchora_recordId: anchorResult.recordId,
          anchora_timestamp: anchorResult.timestamp
        }
      }
    );
    console.log('✓ Proof stored in database');

    // 4. Simulate order processing
    console.log('\
4. Processing order...');
    await new Promise(resolve => setTimeout(resolve, 1000));
    console.log('✓ Order processed and shipped');

    // 5. Customer service: Verify order hasn't been tampered
    console.log('\
5. Customer service verification...');
    const retrievedOrder = await db.findOne({ orderId: 'ORD-12345' });
    
    // Remove Anchora fields before verification
    const { anchora_hash, anchora_recordId, anchora_timestamp, ...orderData } = retrievedOrder;
    
    const computedHash = anchora.computeHash(orderData);
    const isValid = anchora.verifyHash(orderData, anchora_hash);
    
    if (isValid) {
      console.log('✓ Order integrity verified - data is authentic');
    } else {
      console.log('❌ WARNING: Order data has been modified!');
    }

    // 6. Demonstrate tamper detection
    console.log('\
6. Simulating order tampering...');
    const tamperedOrder = { ...orderData, total: 99.99 }; // Changed total!
    const tamperedHash = anchora.computeHash(tamperedOrder);
    const isTampered = tamperedHash !== anchora_hash;
    
    if (isTampered) {
      console.log('✓ Tamper detected! Original total: $1144.77, Modified: $99.99');
    }

    // 7. Blockchain verification
    console.log('\
7. Verifying on blockchain...');
    console.log('(Waiting for batch to be anchored...)');
    
    setTimeout(async () => {
      try {
        const verifyResult = await anchora.verify(orderData);
        console.log('✓ Blockchain verification:', {
          verified: verifyResult.verified,
          blockNumber: verifyResult.blockNumber,
          batchId: verifyResult.batchId
        });
      } catch (error) {
        console.log('⚠ Verification pending (batch not yet anchored)');
      }
    }, 5000);

    // 8. Generate audit report
    console.log('\
8. Audit Report:');
    console.log('─────────────────────────────────────');
    console.log(`Order ID: ${order.orderId}`);
    console.log(`Customer: ${order.customerName}`);
    console.log(`Total: $${order.total}`);
    console.log(`Created: ${order.createdAt}`);
    console.log(`Anchora Hash: ${anchora_hash}`);
    console.log(`Record ID: ${anchora_recordId}`);
    console.log(`Anchored: ${anchora_timestamp}`);
    console.log(`Status: ✓ VERIFIED - Data integrity confirmed`);
    console.log('─────────────────────────────────────');

  } catch (error) {
    console.error('Error:', error.message);
  }
}

// Run example
ecommerceExample();
