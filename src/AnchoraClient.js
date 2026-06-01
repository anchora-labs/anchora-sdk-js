const axios = require('axios');
const HashService = require('./services/HashService');
const EncryptionService = require('./services/EncryptionService');
const FileService = require('./services/FileService');
const KeyManager = require('./services/KeyManager');
const {
  AnchoraError,
  ValidationError,
  AuthenticationError,
  NetworkError,
  VerificationError,
} = require('./errors/AnchoraError');

class AnchoraClient {
  constructor(config) {
    if (!config.apiKey) {
      throw new ValidationError('API key is required');
    }

    this.apiKey = config.apiKey;
    this.projectId = config.projectId;
    this.baseURL = config.baseURL || 'https://api.anchora.co.in';
    this.timeout = config.timeout || 30000;
    this.retries = config.retries || 3;
    this.retryDelay = config.retryDelay || 1000;
    this.debug = config.debug || false;
    this.logger = config.logger || console;

    this.client = axios.create({
      baseURL: this.baseURL,
      timeout: this.timeout,
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
        ...(this.projectId && { 'x-project-id': this.projectId }),
      },
    });

    // Lazy-initialized KeyManager instance
    this._keys = null;

    // Request interceptor — debug logging + timing
    this.client.interceptors.request.use((reqConfig) => {
      reqConfig._startTime = Date.now();
      if (this.debug) {
        this.logger.log(`[Anchora SDK] → ${reqConfig.method.toUpperCase()} ${reqConfig.baseURL}${reqConfig.url}`);
        if (reqConfig.data) {
          this.logger.log(`[Anchora SDK]   Body:`, JSON.stringify(reqConfig.data).substring(0, 500));
        }
      }
      return reqConfig;
    });

    // Response interceptor — debug logging + retry logic
    this.client.interceptors.response.use(
      (response) => {
        if (this.debug) {
          const duration = response.config._startTime ? Date.now() - response.config._startTime : '?';
          this.logger.log(`[Anchora SDK] ← ${response.status} (${duration}ms)`);
        }
        return response;
      },
      async (error) => {
        if (this.debug) {
          const duration = error.config?._startTime ? Date.now() - error.config._startTime : '?';
          this.logger.warn(`[Anchora SDK] ← ERROR ${error.response?.status || 'NETWORK'} (${duration}ms): ${error.message}`);
        }

        const config = error.config;

        if (!config || !config.retryCount) {
          config.retryCount = 0;
        }

        if (config.retryCount < this.retries) {
          config.retryCount += 1;
          if (this.debug) {
            this.logger.log(`[Anchora SDK]   Retry ${config.retryCount}/${this.retries}...`);
          }
          await this._delay(this.retryDelay * config.retryCount);
          return this.client(config);
        }

        return Promise.reject(this._handleError(error));
      }
    );
  }

  async anchor(data, options = {}) {
    try {
      if (!data) {
        throw new ValidationError('Data is required for anchoring');
      }

      if (options.encrypt && !options.encryptionKey) {
        throw new ValidationError('Encryption key is required when encrypt=true');
      }

      if (options.encryptionKey) {
        try {
          EncryptionService.validateKey(options.encryptionKey);
        } catch (error) {
          throw new ValidationError(error.message);
        }
      }

      const payload = {
        data: data,
        metadata: options.metadata || {},
      };

      if (options.webhookUrl) {
        payload.webhookUrl = options.webhookUrl;
      }

      if (options.encrypt) {
        payload.encrypt = true;
        payload.encryptionKey = options.encryptionKey;
      }

      if (options.collection) {
        payload.collection = options.collection;
      }

      if (options.hashOnly !== undefined) {
        payload.hashOnly = options.hashOnly;
      }

      if (this.projectId) {
        payload.projectId = this.projectId;
      }

      const response = await this.client.post('/v1/anchor', payload);

      return {
        success: response.data.success,
        message: response.data.message,
        hash: response.data.hash,
        recordId: response.data.recordId,
        status: response.data.status,
        collection: response.data.collection || null,
        isEncrypted: response.data.isEncrypted || false,
        encryptionAlgorithm: response.data.encryptionAlgorithm || null,
        hashOnly: response.data.hashOnly || false,
        queuedAt: response.data.queuedAt,
      };
    } catch (error) {
      throw this._handleError(error);
    }
  }

  async verify(data, options = {}) {
    try {
      if (!data) {
        throw new ValidationError('Data is required for verification');
      }

      // Auto-compute hash from data if not provided
      const hash = options.hash || HashService.computeHash(data);

      const payload = {
        data: data,
        hash: hash,
      };

      if (options.blockNumber) {
        payload.blockNumber = options.blockNumber;
      }

      if (options.merkleProof) {
        payload.merkleProof = options.merkleProof;
      }

      const response = await this.client.post('/v1/verify', payload);

      return {
        success: response.data.success,
        verified: response.data.verified,
        status: response.data.status,
        message: response.data.message,
        hash: response.data.hash,
        blockNumber: response.data.blockNumber,
        merkleRoot: response.data.merkleRoot,
        verifiedAt: response.data.verifiedAt,
        providedHash: response.data.providedHash,
        computedHash: response.data.computedHash,
      };
    } catch (error) {
      throw this._handleError(error);
    }
  }

  async getProof(hash) {
    try {
      if (!hash) {
        throw new ValidationError('Hash is required');
      }

      const response = await this.client.get(`/v1/proof/${hash}`);

      return {
        success: response.data.success,
        hash: response.data.hash,
        status: response.data.status,
        proof: response.data.proof,
        metadata: response.data.metadata,
      };
    } catch (error) {
      throw this._handleError(error);
    }
  }

  async getBatch(batchId) {
    try {
      if (!batchId) {
        throw new ValidationError('Batch ID is required');
      }

      const response = await this.client.get(`/v1/batch/${batchId}`);

      return {
        success: response.data.success,
        batch: response.data.batch,
      };
    } catch (error) {
      throw this._handleError(error);
    }
  }

  async anchorBatch(records, options = {}) {
    try {
      if (!records || !Array.isArray(records) || records.length === 0) {
        throw new ValidationError('Records array is required and must not be empty');
      }

      if (records.length > 100) {
        throw new ValidationError('Maximum 100 records allowed per batch');
      }

      const processedRecords = records.map((record, index) => {
        if (!record.data) {
          throw new ValidationError(`Record at index ${index} is missing required 'data' field`);
        }

        if (record.encrypt && !record.encryptionKey) {
          throw new ValidationError(`Record at index ${index} requires encryptionKey when encrypt=true`);
        }

        if (record.encryptionKey) {
          try {
            EncryptionService.validateKey(record.encryptionKey);
          } catch (error) {
            throw new ValidationError(`Record at index ${index}: ${error.message}`);
          }
        }

        const processedRecord = {
          data: record.data,
        };

        if (record.metadata) {
          processedRecord.metadata = record.metadata;
        }

        if (record.collection) {
          processedRecord.collection = record.collection;
        }

        if (record.encrypt) {
          processedRecord.encrypt = true;
          processedRecord.encryptionKey = record.encryptionKey;
        }

        if (record.hashOnly !== undefined) {
          processedRecord.hashOnly = record.hashOnly;
        }

        if (record.webhookUrl) {
          processedRecord.webhookUrl = record.webhookUrl;
        }

        return processedRecord;
      });

      const payload = {
        records: processedRecords,
      };

      if (options.webhookUrl) {
        payload.webhookUrl = options.webhookUrl;
      }

      if (this.projectId) {
        payload.projectId = this.projectId;
      }

      const response = await this.client.post('/v1/anchor/batch', payload);

      return {
        success: response.data.success,
        message: response.data.message,
        batchId: response.data.batchId,
        totalRecords: response.data.totalRecords,
        results: response.data.results,
        summary: response.data.summary,
      };
    } catch (error) {
      throw this._handleError(error);
    }
  }

  async getHealth() {
    try {
      const response = await this.client.get('/health');

      return {
        status: response.data.status,
        service: response.data.service,
        version: response.data.version,
        timestamp: response.data.timestamp,
        checks: response.data.checks || {},
        responseTime: response.data.responseTime,
      };
    } catch (error) {
      throw this._handleError(error);
    }
  }

  async getWebhooks(options = {}) {
    try {
      const {
        status,
        startDate,
        endDate,
        limit = 50,
        offset = 0,
        recordId,
        collection
      } = options;

      const params = new URLSearchParams();
      if (status) params.append('status', status);
      if (startDate) params.append('startDate', startDate);
      if (endDate) params.append('endDate', endDate);
      if (limit) params.append('limit', limit.toString());
      if (offset) params.append('offset', offset.toString());
      if (recordId) params.append('recordId', recordId);
      if (collection) params.append('collection', collection);

      const response = await this.client.get(`/v1/webhooks?${params.toString()}`);

      return {
        success: response.data.success,
        data: response.data.data,
        pagination: response.data.pagination,
        summary: response.data.summary
      };
    } catch (error) {
      throw this._handleError(error);
    }
  }

  async retryWebhook(recordId) {
    try {
      if (!recordId) {
        throw new ValidationError('Record ID is required');
      }

      const response = await this.client.post(`/v1/webhooks/${recordId}/retry`);

      return {
        success: response.data.success,
        message: response.data.message,
        recordId: response.data.recordId,
        webhookStatus: response.data.webhookStatus,
        webhookSentAt: response.data.webhookSentAt,
        retryCount: response.data.retryCount
      };
    } catch (error) {
      throw this._handleError(error);
    }
  }

  async getBatches(options = {}) {
    try {
      const {
        status,
        startDate,
        endDate,
        limit = 50,
        offset = 0,
        sortBy = 'createdAt',
        sortOrder = 'desc'
      } = options;

      const params = new URLSearchParams();
      if (status) params.append('status', status);
      if (startDate) params.append('startDate', startDate);
      if (endDate) params.append('endDate', endDate);
      if (limit) params.append('limit', limit.toString());
      if (offset) params.append('offset', offset.toString());
      if (sortBy) params.append('sortBy', sortBy);
      if (sortOrder) params.append('sortOrder', sortOrder);

      const response = await this.client.get(`/v1/batches?${params.toString()}`);

      return {
        success: response.data.success,
        data: response.data.data,
        pagination: response.data.pagination,
        summary: response.data.summary
      };
    } catch (error) {
      throw this._handleError(error);
    }
  }

  async getBatchDetails(batchId) {
    try {
      if (!batchId) {
        throw new ValidationError('Batch ID is required');
      }

      const response = await this.client.get(`/v1/batches/${batchId}`);

      return {
        success: response.data.success,
        batch: response.data.data.batch,
        records: response.data.data.records,
        stats: response.data.data.stats
      };
    } catch (error) {
      throw this._handleError(error);
    }
  }

  async getAnalytics(options = {}) {
    try {
      const {
        startDate,
        endDate,
        granularity = 'day'
      } = options;

      const params = new URLSearchParams();
      if (startDate) params.append('startDate', startDate);
      if (endDate) params.append('endDate', endDate);
      if (granularity) params.append('granularity', granularity);

      const response = await this.client.get(`/v1/analytics?${params.toString()}`);

      return {
        success: response.data.success,
        data: response.data.data,
        filters: response.data.filters
      };
    } catch (error) {
      throw this._handleError(error);
    }
  }

  async getAnalyticsSummary() {
    try {
      const response = await this.client.get('/v1/analytics/summary');

      return {
        success: response.data.success,
        totalRecords: response.data.data.totalRecords,
        totalBatches: response.data.data.totalBatches,
        recentActivity: response.data.data.recentActivity
      };
    } catch (error) {
      throw this._handleError(error);
    }
  }

  computeHash(data) {
    return HashService.computeHash(data);
  }

  verifyHash(data, expectedHash) {
    return HashService.verifyHash(data, expectedHash);
  }

  async encrypt(data, encryptionKey) {
    return await EncryptionService.encrypt(data, encryptionKey);
  }

  async decrypt(encryptedData, encryptionKey, iv, authTag, salt, iterations) {
    return await EncryptionService.decrypt(encryptedData, encryptionKey, iv, authTag, salt, iterations);
  }

  validateEncryptionKey(encryptionKey) {
    return EncryptionService.validateKey(encryptionKey);
  }

  generateEncryptionKey(length) {
    return EncryptionService.generateKey(length);
  }

  async anchorWithEncryption(data, encryptionKey, options = {}) {
    try {
      return await this.anchor(data, {
        ...options,
        encrypt: true,
        encryptionKey: encryptionKey
      });
    } catch (error) {
      throw this._handleError(error);
    }
  }

  async verifyWithDecryption(encryptedData, encryptionKey, iv, authTag, salt, iterations, expectedHash) {
    try {
      const decryptedData = await this.decrypt(encryptedData, encryptionKey, iv, authTag, salt, iterations);
      const computedHash = this.computeHash(decryptedData);

      if (computedHash !== expectedHash) {
        throw new VerificationError('Data has been tampered with - hash mismatch');
      }

      const verificationResult = await this.verify(decryptedData);

      return {
        ...verificationResult,
        decryptedData,
        tampered: false,
      };
    } catch (error) {
      if (error instanceof VerificationError) {
        return {
          verified: false,
          tampered: true,
          error: error.message,
        };
      }
      throw this._handleError(error);
    }
  }

  // ==================== HYBRID API v2.0 METHODS ====================

  async anchorEncrypted(data, encryptionKey, options = {}) {
    try {
      if (!data) {
        throw new ValidationError('Data is required');
      }

      if (!encryptionKey) {
        throw new ValidationError('Encryption key is required');
      }

      EncryptionService.validateKey(encryptionKey);

      const payload = {
        data,
        encryptionKey,
        mutableFields: options.mutableFields || [],
        immutableFields: options.immutableFields || [],
        hashFields: options.hashFields || [],
        collection: options.collection,
        metadata: options.metadata,
        webhookUrl: options.webhookUrl,
        createVersion: options.createVersion
      };

      const response = await this.client.post('/v1/anchor/encrypted', payload);

      return {
        success: response.data.success,
        recordId: response.data.recordId,
        hash: response.data.hash,
        status: response.data.status,
        encrypted: response.data.encrypted,
        fieldInfo: response.data.fieldInfo,
        securityInfo: response.data.securityInfo,
        warnings: response.data.warnings,
        collection: response.data.collection,
        timestamp: response.data.timestamp,
        processingTime: response.data.processingTime
      };
    } catch (error) {
      throw this._handleError(error);
    }
  }

  async anchorPlain(data, options = {}) {
    try {
      if (!data) {
        throw new ValidationError('Data is required');
      }

      const payload = {
        data,
        mutableFields: options.mutableFields || [],
        immutableFields: options.immutableFields || [],
        hashFields: options.hashFields || [],
        collection: options.collection,
        metadata: options.metadata,
        webhookUrl: options.webhookUrl,
        createVersion: options.createVersion
      };

      const response = await this.client.post('/v1/anchor/plain', payload);

      return {
        success: response.data.success,
        recordId: response.data.recordId,
        hash: response.data.hash,
        status: response.data.status,
        encrypted: response.data.encrypted,
        fieldInfo: response.data.fieldInfo,
        warnings: response.data.warnings,
        collection: response.data.collection,
        timestamp: response.data.timestamp,
        processingTime: response.data.processingTime
      };
    } catch (error) {
      throw this._handleError(error);
    }
  }

  async anchorHash(data, options = {}) {
    try {
      if (!data) {
        throw new ValidationError('Data is required');
      }

      const payload = {
        data,
        hashFields: options.hashFields || [],
        collection: options.collection,
        metadata: options.metadata,
        webhookUrl: options.webhookUrl
      };

      const response = await this.client.post('/v1/anchor/hash', payload);

      return {
        success: response.data.success,
        recordId: response.data.recordId,
        hash: response.data.hash,
        status: response.data.status,
        hashOnly: response.data.hashOnly,
        fieldInfo: response.data.fieldInfo,
        collection: response.data.collection,
        timestamp: response.data.timestamp,
        processingTime: response.data.processingTime
      };
    } catch (error) {
      throw this._handleError(error);
    }
  }

  async anchorSecure(data, encryptionKey, options = {}) {
    try {
      if (!data) {
        throw new ValidationError('Data is required');
      }

      if (!encryptionKey) {
        throw new ValidationError('Encryption key is required');
      }

      EncryptionService.validateKey(encryptionKey);

      const payload = {
        data,
        encryptionKey,
        mutableFields: options.mutableFields || [],
        immutableFields: options.immutableFields || [],
        hashFields: options.hashFields || [],
        complianceLevel: options.complianceLevel || 'STANDARD',
        collection: options.collection,
        metadata: options.metadata,
        webhookUrl: options.webhookUrl,
        createVersion: options.createVersion
      };

      const response = await this.client.post('/v1/anchor/secure', payload);

      return {
        success: response.data.success,
        recordId: response.data.recordId,
        hash: response.data.hash,
        status: response.data.status,
        encrypted: response.data.encrypted,
        securityLevel: response.data.securityLevel,
        complianceLevel: response.data.complianceLevel,
        fieldInfo: response.data.fieldInfo,
        securityInfo: response.data.securityInfo,
        warnings: response.data.warnings,
        collection: response.data.collection,
        timestamp: response.data.timestamp,
        processingTime: response.data.processingTime
      };
    } catch (error) {
      throw this._handleError(error);
    }
  }

  // ==================== CRUD OPERATIONS ====================

  async getRecord(recordId) {
    try {
      if (!recordId) {
        throw new ValidationError('Record ID is required');
      }

      const response = await this.client.get(`/v1/records/${recordId}`);

      return {
        success: response.data.success,
        record: response.data.record
      };
    } catch (error) {
      throw this._handleError(error);
    }
  }

  async decryptRecord(recordId, encryptionKey) {
    try {
      if (!recordId) {
        throw new ValidationError('Record ID is required');
      }

      if (!encryptionKey) {
        throw new ValidationError('Encryption key is required');
      }

      const response = await this.client.post(`/v1/records/${recordId}/decrypt`, {
        encryptionKey
      });

      return {
        success: response.data.success,
        data: response.data.data
      };
    } catch (error) {
      throw this._handleError(error);
    }
  }

  async getRecordData(recordId) {
    try {
      if (!recordId) {
        throw new ValidationError('Record ID is required');
      }

      const response = await this.client.get(`/v1/records/${recordId}/data`);

      return {
        success: response.data.success,
        data: response.data.data
      };
    } catch (error) {
      throw this._handleError(error);
    }
  }

  async updateMutableFields(recordId, updates, encryptionKey, options = {}) {
    try {
      if (!recordId) {
        throw new ValidationError('Record ID is required');
      }

      if (!updates) {
        throw new ValidationError('Updates are required');
      }

      const payload = {
        updates,
        createVersion: options.createVersion
      };

      if (encryptionKey) {
        payload.encryptionKey = encryptionKey;
      }

      const response = await this.client.put(`/v1/records/${recordId}/mutable`, payload);

      return {
        success: response.data.success,
        recordId: response.data.recordId,
        updatedFields: response.data.updatedFields,
        updatedHashes: response.data.updatedHashes,
        version: response.data.version,
        updatedAt: response.data.updatedAt
      };
    } catch (error) {
      throw this._handleError(error);
    }
  }

  async updateRecordData(recordId, data, options = {}) {
    try {
      if (!recordId) {
        throw new ValidationError('Record ID is required');
      }

      if (!data) {
        throw new ValidationError('Data is required');
      }

      const payload = {
        updates: data,  // API expects 'updates' not 'data'
        createVersion: options.createVersion
      };

      const response = await this.client.put(`/v1/records/${recordId}/data`, payload);

      return {
        success: response.data.success,
        recordId: response.data.recordId,
        version: response.data.version,
        updatedFields: response.data.updatedFields,
        updatedAt: response.data.updatedAt
      };
    } catch (error) {
      throw this._handleError(error);
    }
  }

  async searchRecords(field, value, options = {}) {
    try {
      if (!field) {
        throw new ValidationError('Field name is required');
      }

      if (value === undefined || value === null) {
        throw new ValidationError('Search value is required');
      }

      const payload = {
        field,
        value,
        mode: options.mode || 'hash',
        page: options.page || 1,
        limit: options.limit || 50
      };

      const response = await this.client.post('/v1/records/search', payload);

      return {
        success: response.data.success,
        records: response.data.records,
        pagination: response.data.pagination
      };
    } catch (error) {
      throw this._handleError(error);
    }
  }

  async deleteRecord(recordId, options = {}) {
    try {
      if (!recordId) {
        throw new ValidationError('Record ID is required');
      }

      const payload = {
        mode: options.mode || 'soft',
      };

      if (options.encryptionKey) {
        payload.encryptionKey = options.encryptionKey;
      }

      if (options.confirmDelete) {
        payload.confirmDelete = options.confirmDelete;
      }

      const response = await this.client.delete(`/v1/records/${recordId}`, {
        data: payload
      });

      return {
        success: response.data.success,
        message: response.data.message,
        deletedAt: response.data.deletedAt
      };
    } catch (error) {
      throw this._handleError(error);
    }
  }

  async getRateLimitStatus() {
    try {
      const response = await this.client.get('/v1/rate-limit/status');

      return {
        success: response.data.success,
        rateLimit: response.data.rateLimit
      };
    } catch (error) {
      throw this._handleError(error);
    }
  }

  // ==================== FILE OPERATIONS ====================

  /**
   * Hash a file locally using SHA-256
   * @param {string|Buffer} filePathOrBuffer - File path or Buffer
   * @returns {Promise<Object>} - Hash and file info
   */
  async hashFile(filePathOrBuffer) {
    try {
      const hash = await FileService.hashFile(filePathOrBuffer);
      
      let fileInfo = null;
      if (typeof filePathOrBuffer === 'string') {
        fileInfo = FileService.getFileInfo(filePathOrBuffer);
      }

      return {
        success: true,
        hash,
        fileInfo
      };
    } catch (error) {
      throw new ValidationError(error.message);
    }
  }

  /**
   * Upload and anchor a file to VaaS
   * @param {string} filePath - Path to file
   * @param {Object} options - Upload options (metadata, collection)
   * @returns {Promise<Object>} - Anchor result
   */
  async anchorFile(filePath, options = {}) {
    try {
      if (!filePath) {
        throw new ValidationError('File path is required');
      }

      // Create form data
      const form = FileService.createFileUploadForm(filePath, options);

      // Upload file
      const response = await this.client.post('/v1/anchor/file', form, {
        headers: {
          ...form.getHeaders()
        },
        maxBodyLength: Infinity,
        maxContentLength: Infinity
      });

      return {
        success: response.data.success,
        recordId: response.data.recordId,
        hash: response.data.hash,
        status: response.data.status,
        collection: response.data.collection,
        fileInfo: response.data.fileInfo,
        timestamp: response.data.timestamp
      };
    } catch (error) {
      throw this._handleError(error);
    }
  }

  /**
   * Verify a file against its hash on VaaS
   * @param {string|Buffer} filePathOrBuffer - File path or Buffer
   * @param {string} expectedHash - Expected hash to verify against
   * @returns {Promise<Object>} - Verification result
   */
  async verifyFile(filePathOrBuffer, expectedHash) {
    try {
      if (!filePathOrBuffer) {
        throw new ValidationError('File path or buffer is required');
      }

      if (!expectedHash) {
        throw new ValidationError('Expected hash is required');
      }

      // Hash the file
      const hash = await FileService.hashFile(filePathOrBuffer);

      // Check if hash matches
      const hashMatches = hash === expectedHash;

      // If hash matches, verify on blockchain
      let blockchainVerification = null;
      if (hashMatches) {
        try {
          const verifyResponse = await this.verify(hash);
          blockchainVerification = verifyResponse;
        } catch (error) {
          // If verification fails, file is not on blockchain yet
          blockchainVerification = {
            success: false,
            verified: false,
            message: 'Hash not found on blockchain'
          };
        }
      }

      return {
        success: true,
        hashMatches,
        computedHash: hash,
        expectedHash,
        blockchainVerification
      };
    } catch (error) {
      throw this._handleError(error);
    }
  }

  /**
   * Get file upload endpoint information
   * @returns {Promise<Object>} - File upload info
   */
  async getFileUploadInfo() {
    try {
      const response = await this.client.get('/v1/anchor/file/info');

      return {
        success: response.data.success,
        supportedFormats: response.data.supportedFormats,
        maxFileSize: response.data.maxFileSize,
        maxFileSizeInMB: response.data.maxFileSizeInMB,
        endpoint: response.data.endpoint,
        method: response.data.method,
        contentType: response.data.contentType,
        fields: response.data.fields
      };
    } catch (error) {
      throw this._handleError(error);
    }
  }

  /**
   * Access the KeyManager for key management operations (X3DH, backup, etc.)
   * Lazily initialized on first access.
   * @returns {KeyManager}
   */
  get keys() {
    if (!this._keys) {
      this._keys = new KeyManager(this);
    }
    return this._keys;
  }

  _handleError(error) {
    if (error instanceof AnchoraError) {
      return error;
    }

    if (error.response) {
      const status = error.response.status;
      const message = error.response.data?.error || error.response.data?.message || error.message;

      if (status === 401 || status === 403) {
        return new AuthenticationError(message);
      }

      if (status === 400) {
        return new ValidationError(message);
      }

      return new AnchoraError(message, 'API_ERROR', status);
    }

    if (error.request) {
      return new NetworkError('Network error - unable to reach Anchora API');
    }

    return new AnchoraError(error.message, 'UNKNOWN_ERROR', 500);
  }

  _delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

module.exports = AnchoraClient;
