const crypto = require('crypto');

class HashService {
  static computeHash(data) {
    // Reject ONLY undefined. We must accept null/0/false/'' because the
    // vaas-api server does — anchoring those values is legitimate. The
    // previous `if (!data)` check was overly strict and made the SDK
    // disagree with the server's hashing contract (a parity bug).
    if (data === undefined) {
      throw new Error('Data is required for hashing (got undefined)');
    }

    // Match the server: route ALL inputs through canonicalJSON so the
    // hash is byte-identical to vaas-api computeHash(). The server
    // doesn't special-case strings/primitives — it always canonicalizes.
    const normalized = this.canonicalJSON(data);

    return crypto
      .createHash('sha256')
      .update(normalized)
      .digest('hex');
  }

  static canonicalJSON(obj) {
    if (obj === null) return 'null';
    if (typeof obj !== 'object') return JSON.stringify(obj);
    if (Array.isArray(obj)) {
      return '[' + obj.map(item => this.canonicalJSON(item)).join(',') + ']';
    }

    const keys = Object.keys(obj).sort();
    const pairs = keys.map(key => {
      const value = this.canonicalJSON(obj[key]);
      return `"${key}":${value}`;
    });

    return '{' + pairs.join(',') + '}';
  }

  static verifyHash(data, expectedHash) {
    const computedHash = this.computeHash(data);
    return computedHash === expectedHash;
  }
}

module.exports = HashService;
