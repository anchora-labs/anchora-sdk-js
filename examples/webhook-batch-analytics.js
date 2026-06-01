const AnchoraClient = require('../src/AnchoraClient');

const client = new AnchoraClient({
  apiKey: process.env.ANCHORA_API_KEY || 'dcp_live_your_api_key_here',
  baseURL: process.env.ANCHORA_API_URL || 'http://localhost:4000'
});

async function webhookManagementExample() {
  console.log('\
=== Webhook Management Example ===\
');

  try {
    console.log('1. Get failed webhooks...');
    const failedWebhooks = await client.getWebhooks({
      status: 'FAILED',
      limit: 10
    });

    console.log(`Found ${failedWebhooks.data.length} failed webhooks`);
    console.log('Summary:', failedWebhooks.summary);

    if (failedWebhooks.data.length > 0) {
      const webhook = failedWebhooks.data[0];
      console.log(`\
Retrying webhook for record: ${webhook._id}`);
      console.log(`Previous attempts: ${webhook.webhookRetries}`);
      console.log(`Last error: ${webhook.webhookError}`);

      try {
        const retryResult = await client.retryWebhook(webhook._id);
        console.log('✅ Webhook retry successful!');
        console.log('Status:', retryResult.webhookStatus);
        console.log('Retry count:', retryResult.retryCount);
      } catch (error) {
        console.log('❌ Webhook retry failed:', error.message);
      }
    }

    console.log('\
2. Get all webhooks (paginated)...');
    const allWebhooks = await client.getWebhooks({
      limit: 20,
      offset: 0
    });

    console.log(`Total webhooks: ${allWebhooks.pagination.total}`);
    console.log(`Showing: ${allWebhooks.data.length}`);
    console.log(`Has more: ${allWebhooks.pagination.hasMore}`);

    console.log('\
3. Filter webhooks by collection...');
    const orderWebhooks = await client.getWebhooks({
      collection: 'orders',
      limit: 5
    });

    console.log(`Order webhooks: ${orderWebhooks.data.length}`);
    orderWebhooks.data.forEach((webhook, index) => {
      console.log(`  [${index + 1}] ${webhook.hash.slice(0, 16)}... - ${webhook.webhookStatus}`);
    });

  } catch (error) {
    console.error('Error:', error.message);
  }
}

async function batchManagementExample() {
  console.log('\
=== Batch Management Example ===\
');

  try {
    console.log('1. Get all batches...');
    const batches = await client.getBatches({
      limit: 10,
      sortBy: 'createdAt',
      sortOrder: 'desc'
    });

    console.log(`Total batches: ${batches.pagination.total}`);
    console.log('Summary:', batches.summary);

    if (batches.data.length > 0) {
      console.log('\
Recent batches:');
      batches.data.slice(0, 5).forEach((batch, index) => {
        console.log(`  [${index + 1}] Batch ${batch.batchId}`);
        console.log(`      Status: ${batch.status}`);
        console.log(`      Total records: ${batch.recordCount}`);
        console.log(`      Your records: ${batch.projectRecordCount}`);
        console.log(`      Block: ${batch.blockNumber || 'pending'}`);
      });

      console.log('\
2. Get batch details...');
      const firstBatch = batches.data[0];
      const details = await client.getBatchDetails(firstBatch.batchId);

      console.log(`\
Batch ${details.batch.batchId} Details:`);
      console.log('Merkle Root:', details.batch.merkleRoot);
      console.log('Block Number:', details.batch.blockNumber);
      console.log('Transaction Hash:', details.batch.transactionHash);
      console.log('Status:', details.batch.status);

      console.log('\
Your Records in this Batch:');
      console.log(`Total: ${details.records.length}`);
      console.log('Stats:', details.stats);

      console.log('\
Sample Records:');
      details.records.slice(0, 3).forEach((record, index) => {
        console.log(`  [${index + 1}] ${record.hash.slice(0, 16)}...`);
        console.log(`      Status: ${record.status}`);
        console.log(`      Collection: ${record.collection || 'none'}`);
        console.log(`      Encrypted: ${record.isEncrypted}`);
      });
    }

    console.log('\
3. Filter by status...');
    const anchoredBatches = await client.getBatches({
      status: 'ANCHORED',
      limit: 5
    });

    console.log(`Anchored batches: ${anchoredBatches.data.length}`);

  } catch (error) {
    console.error('Error:', error.message);
  }
}

async function analyticsExample() {
  console.log('\
=== Analytics Example ===\
');

  try {
    console.log('1. Get comprehensive analytics (last 30 days)...');
    const analytics = await client.getAnalytics({
      granularity: 'day'
    });

    console.log('\
📊 Overview:');
    console.log(`Total Records: ${analytics.data.overview.totalRecords}`);
    console.log(`Total Batches: ${analytics.data.overview.totalBatches}`);
    console.log(`Success Rate: ${analytics.data.overview.successRate}%`);
    console.log(`Avg Records/Batch: ${analytics.data.overview.avgRecordsPerBatch}`);

    console.log('\
📝 Records:');
    console.log(`Total: ${analytics.data.records.total}`);
    console.log('By Status:', analytics.data.records.byStatus);

    console.log('\
📦 Batches:');
    console.log(`Total: ${analytics.data.batches.total}`);
    console.log('By Status:', analytics.data.batches.byStatus);
    console.log(`Total Gas Used: ${analytics.data.batches.totalGasUsed}`);
    console.log(`Total Cost: ${analytics.data.batches.totalCost} ETH`);

    console.log('\
🔔 Webhooks:');
    console.log(`Total: ${analytics.data.webhooks.total}`);
    console.log('By Status:', analytics.data.webhooks.byStatus);
    console.log(`Success Rate: ${analytics.data.webhooks.successRate}%`);
    console.log(`Avg Retries: ${analytics.data.webhooks.avgRetries}`);

    console.log('\
🔐 Encryption:');
    console.log(`Total Records: ${analytics.data.encryption.total}`);
    console.log(`Encrypted: ${analytics.data.encryption.encrypted}`);
    console.log(`Hash Only: ${analytics.data.encryption.hashOnly}`);
    console.log(`Plain Data: ${analytics.data.encryption.plainData}`);
    console.log(`Encryption Rate: ${analytics.data.encryption.encryptionRate}%`);

    if (analytics.data.collections.length > 0) {
      console.log('\
📚 Top Collections:');
      analytics.data.collections.slice(0, 5).forEach((col, index) => {
        console.log(`  [${index + 1}] ${col.name}`);
        console.log(`      Records: ${col.count}`);
        console.log(`      Encrypted: ${col.encrypted} (${col.encryptionRate}%)`);
        console.log(`      Anchored: ${col.anchored}`);
      });
    }

    if (analytics.data.timeSeries.length > 0) {
      console.log('\
📈 Time Series (last 7 days):');
      analytics.data.timeSeries.slice(-7).forEach((point) => {
        console.log(`  ${point.date}: ${point.records} records (${point.anchored} anchored, ${point.failed} failed)`);
      });
    }

    console.log('\
🌐 API Usage:');
    console.log(`Total Requests: ${analytics.data.apiUsage.summary.totalRequests}`);
    console.log(`Successful: ${analytics.data.apiUsage.summary.successfulRequests}`);
    console.log(`Failed: ${analytics.data.apiUsage.summary.failedRequests}`);
    console.log(`Avg Response Time: ${Math.round(analytics.data.apiUsage.summary.avgResponseTime)}ms`);

    if (analytics.data.apiUsage.topEndpoints.length > 0) {
      console.log('\
Top Endpoints:');
      analytics.data.apiUsage.topEndpoints.slice(0, 3).forEach((endpoint, index) => {
        console.log(`  [${index + 1}] ${endpoint.method} ${endpoint.endpoint}`);
        console.log(`      Count: ${endpoint.count}`);
        console.log(`      Avg Response Time: ${endpoint.avgResponseTime}ms`);
        console.log(`      Error Rate: ${endpoint.errorRate}%`);
      });
    }

    console.log('\
2. Get quick summary...');
    const summary = await client.getAnalyticsSummary();

    console.log('\
📊 Quick Summary:');
    console.log(`Total Records: ${summary.totalRecords}`);
    console.log(`Total Batches: ${summary.totalBatches}`);

    if (summary.recentActivity.length > 0) {
      console.log('\
Recent Activity:');
      summary.recentActivity.slice(0, 5).forEach((activity, index) => {
        console.log(`  [${index + 1}] ${activity.hash.slice(0, 16)}... - ${activity.status}`);
        console.log(`      Collection: ${activity.collection || 'none'}`);
        console.log(`      Created: ${activity.createdAt}`);
      });
    }

    console.log('\
3. Get analytics for specific date range...');
    const lastWeek = await client.getAnalytics({
      startDate: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
      endDate: new Date().toISOString(),
      granularity: 'day'
    });

    console.log('\
📅 Last 7 Days:');
    console.log(`Total Records: ${lastWeek.data.overview.totalRecords}`);
    console.log(`Success Rate: ${lastWeek.data.overview.successRate}%`);

  } catch (error) {
    console.error('Error:', error.message);
  }
}

async function combinedDashboardExample() {
  console.log('\
=== Combined Dashboard Example ===\
');

  try {
    console.log('Fetching all dashboard data in parallel...\
');

    const [summary, batches, webhooks] = await Promise.all([
      client.getAnalyticsSummary(),
      client.getBatches({ limit: 5, status: 'ANCHORED' }),
      client.getWebhooks({ limit: 5, status: 'FAILED' })
    ]);

    console.log('📊 Dashboard Overview:');
    console.log(`Total Records: ${summary.totalRecords}`);
    console.log(`Total Batches: ${summary.totalBatches}`);
    console.log(`Recent Anchored Batches: ${batches.data.length}`);
    console.log(`Failed Webhooks: ${webhooks.data.length}`);

    if (webhooks.data.length > 0) {
      console.log('\
⚠️  Attention Required:');
      console.log(`${webhooks.data.length} failed webhooks need attention`);
      console.log('Summary:', webhooks.summary);
    }

    console.log('\
✅ Dashboard loaded successfully!');

  } catch (error) {
    console.error('Error:', error.message);
  }
}

async function main() {
  console.log('🚀 Anchora SDK - Webhook, Batch & Analytics Examples\
');

  try {
    await webhookManagementExample();
    
    await batchManagementExample();
    
    await analyticsExample();
    
    await combinedDashboardExample();

    console.log('\
✅ All examples completed successfully!\
');
  } catch (error) {
    console.error('\
❌ Example failed:', error.message);
    if (error.response) {
      console.error('Response:', error.response.data);
    }
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  webhookManagementExample,
  batchManagementExample,
  analyticsExample,
  combinedDashboardExample
};
