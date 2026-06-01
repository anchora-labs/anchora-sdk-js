const AnchoraClient = require('../src/AnchoraClient');

// Initialize client
const client = new AnchoraClient({
  apiKey: 'your-api-key-here',
  baseURL: process.env.ANCHORA_BASE_URL || 'https://api.anchora.co.in' // override for local dev: http://localhost:4000
});

async function fileUploadExamples() {
  console.log('📁 Anchora SDK - File Upload Examples\
');

  // Example 1: Hash a file locally
  console.log('Example 1: Hash File Locally');
  const hashResult = await client.hashFile('./document.pdf');
  console.log('Hash:', hashResult.hash);
  console.log('File Info:', hashResult.fileInfo);
  console.log('');

  // Example 2: Upload and anchor a file
  console.log('Example 2: Upload and Anchor File');
  const uploadResult = await client.anchorFile('./document.pdf', {
    metadata: {
      documentType: 'certificate',
      issuer: 'University XYZ',
      issueDate: '2025-01-15'
    },
    collection: 'certificates'
  });
  console.log('Record ID:', uploadResult.recordId);
  console.log('Hash:', uploadResult.hash);
  console.log('Status:', uploadResult.status);
  console.log('');

  // Example 3: Verify a file
  console.log('Example 3: Verify File');
  const verifyResult = await client.verifyFile('./document.pdf', uploadResult.hash);
  console.log('Hash Matches:', verifyResult.hashMatches);
  console.log('Blockchain Verified:', verifyResult.blockchainVerification?.verified);
  console.log('');

  // Example 4: Get file upload endpoint info
  console.log('Example 4: Get File Upload Info');
  const info = await client.getFileUploadInfo();
  console.log('Supported Formats:', info.supportedFormats);
  console.log('Max File Size:', info.maxFileSizeInMB, 'MB');
  console.log('');

  // Example 5: Hash from Buffer
  console.log('Example 5: Hash File from Buffer');
  const fs = require('fs');
  const buffer = fs.readFileSync('./document.pdf');
  const bufferHashResult = await client.hashFile(buffer);
  console.log('Hash:', bufferHashResult.hash);
  console.log('');
}

// Use Case: University Certificate Verification
async function universityCertificateExample() {
  console.log('🎓 Use Case: University Certificate Verification\
');

  // Step 1: University uploads certificate
  console.log('Step 1: University uploads certificate');
  const certificate = await client.anchorFile('./student-certificate.pdf', {
    metadata: {
      studentId: 'STU12345',
      studentName: 'John Doe',
      degree: 'Bachelor of Science',
      major: 'Computer Science',
      graduationDate: '2025-05-15',
      issuer: 'University of Technology'
    },
    collection: 'university_certificates'
  });
  console.log('✅ Certificate anchored');
  console.log('   Record ID:', certificate.recordId);
  console.log('   Hash:', certificate.hash);
  console.log('');

  // Step 2: Employer verifies certificate
  console.log('Step 2: Employer verifies certificate');
  const verification = await client.verifyFile(
    './student-certificate.pdf',
    certificate.hash
  );
  
  if (verification.hashMatches) {
    console.log('✅ Certificate is authentic!');
    console.log('   File hash matches');
    if (verification.blockchainVerification?.verified) {
      console.log('   Verified on blockchain');
    }
  } else {
    console.log('❌ Certificate has been tampered with!');
  }
  console.log('');
}

// Use Case: Document Integrity Tracking
async function documentIntegrityExample() {
  console.log('📄 Use Case: Document Integrity Tracking\
');

  // Track multiple documents
  const documents = [
    { path: './contract.pdf', type: 'contract' },
    { path: './invoice.pdf', type: 'invoice' },
    { path: './report.pdf', type: 'report' }
  ];

  for (const doc of documents) {
    console.log(`Uploading ${doc.type}...`);
    const result = await client.anchorFile(doc.path, {
      metadata: {
        documentType: doc.type,
        uploadDate: new Date().toISOString(),
        department: 'Finance'
      },
      collection: 'financial_documents'
    });
    console.log(`✅ ${doc.type} anchored - Record ID: ${result.recordId}`);
  }
  console.log('');
}

// Run examples (uncomment to test)
// fileUploadExamples().catch(console.error);
// universityCertificateExample().catch(console.error);
// documentIntegrityExample().catch(console.error);

module.exports = {
  fileUploadExamples,
  universityCertificateExample,
  documentIntegrityExample
};
