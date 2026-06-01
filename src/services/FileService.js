const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const FormData = require('form-data');

class FileService {
  /**
   * Supported file formats
   */
  static SUPPORTED_FORMATS = ['.pdf', '.jpg', '.jpeg', '.png', '.docx', '.txt', '.json', '.log'];
  
  /**
   * Maximum file size (50MB)
   */
  static MAX_FILE_SIZE = 50 * 1024 * 1024;

  /**
   * Hash a file using SHA-256
   * @param {string|Buffer} filePathOrBuffer - File path or Buffer
   * @returns {Promise<string>} - SHA-256 hash
   */
  static async hashFile(filePathOrBuffer) {
    let buffer;

    if (Buffer.isBuffer(filePathOrBuffer)) {
      buffer = filePathOrBuffer;
    } else if (typeof filePathOrBuffer === 'string') {
      // Validate file exists
      if (!fs.existsSync(filePathOrBuffer)) {
        throw new Error(`File not found: ${filePathOrBuffer}`);
      }

      // Read file
      buffer = await fs.promises.readFile(filePathOrBuffer);
    } else {
      throw new Error('Invalid input: must be file path (string) or Buffer');
    }

    // Validate file size
    if (buffer.length > this.MAX_FILE_SIZE) {
      throw new Error(
        `File too large: ${(buffer.length / (1024 * 1024)).toFixed(2)}MB. ` +
        `Maximum allowed: ${this.MAX_FILE_SIZE / (1024 * 1024)}MB`
      );
    }

    // Compute SHA-256 hash
    return crypto.createHash('sha256').update(buffer).digest('hex');
  }

  /**
   * Get file information
   * @param {string} filePath - Path to file
   * @returns {Object} - File info (name, size, extension, mime type)
   */
  static getFileInfo(filePath) {
    if (!fs.existsSync(filePath)) {
      throw new Error(`File not found: ${filePath}`);
    }

    const stats = fs.statSync(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const name = path.basename(filePath);

    return {
      name,
      size: stats.size,
      sizeInMB: (stats.size / (1024 * 1024)).toFixed(2),
      extension: ext,
      mimeType: this._getMimeType(ext),
      path: filePath
    };
  }

  /**
   * Validate file format
   * @param {string} filePath - Path to file
   * @returns {boolean} - True if valid
   */
  static validateFileFormat(filePath) {
    const ext = path.extname(filePath).toLowerCase();
    return this.SUPPORTED_FORMATS.includes(ext);
  }

  /**
   * Create FormData for file upload
   * @param {string} filePath - Path to file
   * @param {Object} options - Upload options (metadata, collection)
   * @returns {FormData} - FormData object
   */
  static createFileUploadForm(filePath, options = {}) {
    if (!fs.existsSync(filePath)) {
      throw new Error(`File not found: ${filePath}`);
    }

    // Validate format
    if (!this.validateFileFormat(filePath)) {
      const ext = path.extname(filePath);
      throw new Error(
        `Unsupported file format: ${ext}. ` +
        `Supported formats: ${this.SUPPORTED_FORMATS.join(', ')}`
      );
    }

    const form = new FormData();
    
    // Add file
    form.append('file', fs.createReadStream(filePath));

    // Add metadata if provided
    if (options.metadata) {
      form.append('metadata', JSON.stringify(options.metadata));
    }

    // Add collection if provided
    if (options.collection) {
      form.append('collection', options.collection);
    }

    return form;
  }

  /**
   * Get MIME type from extension
   * @private
   */
  static _getMimeType(ext) {
    const mimeTypes = {
      '.pdf': 'application/pdf',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      '.txt': 'text/plain',
      '.json': 'application/json',
      '.log': 'text/plain'
    };

    return mimeTypes[ext] || 'application/octet-stream';
  }
}

module.exports = FileService;
