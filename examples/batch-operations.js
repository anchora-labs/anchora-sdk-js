const { AnchoraClient } = require('../src/index');

const client = new AnchoraClient({
  apiKey: process.env.ANCHORA_API_KEY || 'your-api-key-here',
  baseURL: process.env.ANCHORA_BASE_URL || 'http://localhost:4000',
});

async function basicBatchExample() {
  console.log('\
=== Basic Batch Anchoring ===\
');

  const records = [
    {
      data: {
        orderId: 'ORD-001',
        total: 100.00,
        customer: 'Customer A',
      },
      collection: 'orders',
      metadata: {
        source: 'web-app',
        region: 'US',
      },
    },
    {
      data: {
        orderId: 'ORD-002',
        total: 250.00,
        customer: 'Customer B',
      },
      collection: 'orders',
    },
    {
      data: {
        orderId: 'ORD-003',
        total: 75.50,
        customer: 'Customer C',
      },
      collection: 'orders',
    },
  ];

  try {
    const result = await client.anchorBatch(records, {
      webhookUrl: 'https://yourapp.com/webhook/batch',
    });

    console.log('✅ Batch anchoring successful!');
    console.log('Batch ID:', result.batchId);
    console.log('Total Records:', result.totalRecords);
    console.log('Summary:', result.summary);
    console.log('\
Results:');
    
    result.results.forEach((record, index) => {
      if (record.success) {
        console.log(`  [${index}] ✅ ${record.recordId} - ${record.hash.slice(0, 16)}...`);
      } else {
        console.log(`  [${index}] ❌ Failed: ${record.error}`);
      }
    });

    return result;
  } catch (error) {
    console.error('❌ Batch anchoring failed:', error.message);
    throw error;
  }
}

async function encryptedBatchExample() {
  console.log('\
=== Batch Anchoring with Encryption ===\
');

  const records = [
    {
      data: {
        patientId: 'P-001',
        diagnosis: 'Type 2 Diabetes',
        medication: 'Metformin',
      },
      collection: 'medical-records',
      encrypt: true,
      encryptionKey: client.generateEncryptionKey(32),
      metadata: {
        department: 'Endocrinology',
      },
    },
    {
      data: {
        patientId: 'P-002',
        diagnosis: 'Hypertension',
        medication: 'Lisinopril',
      },
      collection: 'medical-records',
      encrypt: true,
      encryptionKey: client.generateEncryptionKey(32),
      metadata: {
        department: 'Cardiology',
      },
    },
  ];

  try {
    const result = await client.anchorBatch(records);

    console.log('✅ Encrypted batch anchoring successful!');
    console.log('Batch ID:', result.batchId);
    console.log('Summary:', result.summary);
    console.log('\
Encrypted Records:');
    
    result.results.forEach((record, index) => {
      if (record.success && record.encrypted) {
        console.log(`  [${index}] 🔒 ${record.recordId} - Encrypted`);
      }
    });

    return result;
  } catch (error) {
    console.error('❌ Encrypted batch failed:', error.message);
    throw error;
  }
}

async function mixedBatchExample() {
  console.log('\
=== Mixed Batch (Encrypted + Plain) ===\
');

  const records = [
    {
      data: { invoiceId: 'INV-001', amount: 1000 },
      collection: 'invoices',
    },
    {
      data: { 
        ssn: '123-45-6789',
        name: 'John Doe',
      },
      collection: 'sensitive',
      encrypt: true,
      encryptionKey: client.generateEncryptionKey(32),
    },
    {
      data: { productId: 'PROD-001', price: 99.99 },
      collection: 'products',
      hashOnly: true,
    },
  ];

  try {
    const result = await client.anchorBatch(records, {
      webhookUrl: 'https://yourapp.com/webhook',
    });

    console.log('✅ Mixed batch successful!');
    console.log('Batch ID:', result.batchId);
    console.log('Summary:', result.summary);
    console.log('\
Record Types:');
    
    result.results.forEach((record, index) => {
      if (record.success) {
        let type = 'Plain';
        if (record.encrypted) type = '🔒 Encrypted';
        if (records[index].hashOnly) type = '# Hash-only';
        console.log(`  [${index}] ${type} - ${record.recordId}`);
      }
    });

    return result;
  } catch (error) {
    console.error('❌ Mixed batch failed:', error.message);
    throw error;
  }
}

async function errorHandlingExample() {
  console.log('\
=== Batch Error Handling ===\
');

  const records = [
    {
      data: { orderId: 'ORD-001', total: 100 },
      collection: 'orders',
    },
    {
      // Missing 'data' field - will fail
      collection: 'orders',
    },
    {
      data: { orderId: 'ORD-003', total: 300 },
      collection: 'orders',
    },
  ];

  try {
    const result = await client.anchorBatch(records);

    console.log('Batch completed with partial success');
    console.log('Summary:', result.summary);
    console.log('\
Detailed Results:');
    
    result.results.forEach((record, index) => {
      if (record.success) {
        console.log(`  [${index}] ✅ Success - ${record.recordId}`);
      } else {
        console.log(`  [${index}] ❌ Failed - ${record.error}`);
      }
    });

    return result;
  } catch (error) {
    console.error('❌ Batch validation failed:', error.message);
    throw error;
  }
}

async function largeBatchExample() {
  console.log('\
=== Large Batch (100 records) ===\
');

  const records = [];
  for (let i = 1; i <= 100; i++) {
    records.push({
      data: {
        transactionId: `TXN-${String(i).padStart(3, '0')}`,
        amount: Math.random() * 1000,
        timestamp: new Date().toISOString(),
      },
      collection: 'transactions',
      metadata: {
        batch: 'large-batch-test',
        index: i,
      },
    });
  }

  try {
    console.log(`Anchoring ${records.length} records...`);
    const startTime = Date.now();

    const result = await client.anchorBatch(records, {
      webhookUrl: 'https://yourapp.com/webhook/large-batch',
    });

    const duration = Date.now() - startTime;

    console.log('✅ Large batch successful!');
    console.log('Batch ID:', result.batchId);
    console.log('Total Records:', result.totalRecords);
    console.log('Summary:', result.summary);
    console.log('Duration:', duration, 'ms');
    console.log('Average:', (duration / records.length).toFixed(2), 'ms per record');

    return result;
  } catch (error) {
    console.error('❌ Large batch failed:', error.message);
    throw error;
  }
}

async function healthCheckExample() {
  console.log('\
=== Health Check ===\
');

  try {
    const health = await client.getHealth();

    console.log('Service:', health.service);
    console.log('Version:', health.version);
    console.log('Status:', health.status);
    console.log('Response Time:', health.responseTime);
    
    if (health.checks) {
      console.log('\
System Checks:');
      console.log('  MongoDB:', health.checks.mongodb?.status || 'unknown');
      console.log('  Redis:', health.checks.redis?.status || 'unknown');
      console.log('  Worker:', health.checks.worker?.status || 'unknown');
    }

    return health;
  } catch (error) {
    console.error('❌ Health check failed:', error.message);
    throw error;
  }
}

async function runAllExamples() {
  console.log('🚀 Anchora SDK - Batch Operations Examples\
');
  console.log('='.repeat(50));

  try {
    await healthCheckExample();
    await basicBatchExample();
    await encryptedBatchExample();
    await mixedBatchExample();
    await errorHandlingExample();
    await largeBatchExample();

    console.log('\
' + '='.repeat(50));
    console.log('✅ All examples completed successfully!\
');
  } catch (error) {
    console.error('\
❌ Example failed:', error.message);
    process.exit(1);
  }
}

if (require.main === module) {
  runAllExamples();
}

module.exports = {
  basicBatchExample,
  encryptedBatchExample,
  mixedBatchExample,
  errorHandlingExample,
  largeBatchExample,
  healthCheckExample,
};
