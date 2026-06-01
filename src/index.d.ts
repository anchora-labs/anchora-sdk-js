// Type definitions for @anchora/sdk

export interface AnchoraLogger {
  log: (...args: any[]) => void;
  warn: (...args: any[]) => void;
}

export interface AnchoraConfig {
  apiKey: string;
  projectId?: string;
  baseURL?: string;
  timeout?: number;
  retries?: number;
  retryDelay?: number;
  debug?: boolean;
  logger?: AnchoraLogger;
}

export interface AnchorOptions {
  metadata?: Record<string, any>;
  webhookUrl?: string;
  collection?: string;
  encrypt?: boolean;
  encryptionKey?: string;
  hashOnly?: boolean;
}

export interface AnchorResult {
  success: boolean;
  message: string;
  hash: string;
  recordId: string;
  status: string;
  collection: string | null;
  isEncrypted: boolean;
  encryptionAlgorithm: string | null;
  hashOnly: boolean;
  queuedAt: string;
}

export interface VerifyOptions {
  hash?: string;
  blockNumber?: number;
  merkleProof?: string[];
}

export interface VerifyResult {
  success: boolean;
  verified: boolean;
  status: 'VERIFIED' | 'HASH_VERIFIED' | 'TAMPERED' | 'INVALID_PROOF';
  message: string;
  hash: string;
  blockNumber?: number;
  merkleRoot?: string;
  verifiedAt: string;
}

export interface ProofResult {
  success: boolean;
  hash: string;
  status: 'QUEUED' | 'BATCHING' | 'ANCHORED' | 'FAILED';
  message: string;
  queuedAt: string;
  proof?: {
    blockNumber: number;
    transactionHash: string;
    merkleProof: string[];
    batchId: number;
    anchoredAt: string;
  };
}

export interface BatchResult {
  success: boolean;
  batch: {
    batchId: number;
    merkleRoot: string;
    recordCount: number;
    actualRecordCount: number;
    blockNumber: number;
    transactionHash: string;
    gasUsed: number;
    cost: number;
    status: string;
    anchoredAt: string;
    createdAt: string;
  };
}

export interface EncryptionResult {
  encrypted: string;
  iv: string;
  authTag: string;
  salt: string;
  iterations: number;
  algorithm: string;
}

export interface AnchorWithEncryptionResult extends AnchorResult {
  encryptedData?: string;
  originalHash?: string;
}

export interface VerifyWithDecryptionResult extends VerifyResult {
  decryptedData?: any;
  tampered: boolean;
  error?: string;
}

// Hybrid API v2.0 Options
export interface HybridAnchorOptions {
  mutableFields?: string[];
  immutableFields?: string[];
  hashFields?: string[];
  collection?: string;
  metadata?: Record<string, any>;
  webhookUrl?: string;
  webhookEvents?: string[];
  createVersion?: boolean;
}

export interface HybridAnchorResult {
  success: boolean;
  recordId: string;
  hash: string;
  status: string;
  encrypted: boolean;
  fieldInfo: {
    totalFields: number;
    mutableFields: string[];
    immutableFields: string[];
    hashedFields: string[];
    unclassifiedFields: string[];
  };
  warnings?: string[];
  collection: string;
  timestamp: string;
  processingTime?: string;
}

export interface RecordResult {
  success: boolean;
  record: {
    recordId: string;
    hash: string;
    status: 'QUEUED' | 'BATCHING' | 'ANCHORED' | 'FAILED';
    isEncrypted: boolean;
    hashOnly: boolean;
    version: number;
    createdAt: string;
    updatedAt: string;
    collection?: string;
    blockNumber?: number;
    transactionHash?: string;
    anchoredAt?: string;
  };
}

export interface DecryptRecordResult {
  success: boolean;
  data: any;
}

export interface UpdateRecordResult {
  success: boolean;
  recordId: string;
  updatedFields: string[];
  updatedHashes: string[];
  version?: number;
  updatedAt: string;
}

export interface PaginationInfo {
  page: number;
  limit: number;
  totalRecords: number;
  totalPages: number;
  hasNextPage: boolean;
}

export interface SearchRecordsResult {
  success: boolean;
  records: Array<{
    recordId: string;
    hash: string;
    status: string;
    createdAt: string;
    anchoredAt?: string;
  }>;
  pagination: PaginationInfo;
}

export interface DeleteRecordResult {
  success: boolean;
  message: string;
  deletedAt: string;
}

export interface RateLimitStatus {
  success: boolean;
  rateLimit: {
    limit: number;
    remaining: number;
    reset: string;
    window: string;
  };
}

// Key Management Types
export interface KeyPair {
  publicKey: string;
  privateKey: string;
}

export interface KeySet {
  identityKey: KeyPair;
  signedPreKey: { keyPair: KeyPair; signature: string };
  oneTimePreKeys: KeyPair[];
}

export interface RegisterKeysOptions {
  userId: string;
  identityKey: string;
  signedPreKey: { publicKey: string; signature: string };
  oneTimePreKeys: string[];
  deviceId?: string;
  deviceName?: string;
}

export interface KeyBundle {
  userId: string;
  identityKey: string;
  signedPreKey: { publicKey: string; signature: string };
  oneTimePreKey?: string;
  warning?: string;
}

export interface RotateKeysOptions {
  userId: string;
  newSignedPreKey?: { publicKey: string; signature: string };
  newOneTimePreKeys?: string[];
}

export interface BackupOptions {
  userId: string;
  encryptedBundle: string;
  encryptionMetadata?: {
    algorithm?: string;
    argon2Params?: { timeCost?: number; memoryCost?: number; parallelism?: number };
    nonce?: string;
    salt?: string;
  };
  checksum?: string;
}

export interface SharedSecretOptions {
  initiatorUserId: string;
  responderUserId: string;
  initiatorEphemeralKey: string;
}

export interface SharedSecretResult {
  sessionId: string;
  responderIdentityKey: string;
  responderSignedPreKey: { publicKey: string; signature: string };
  responderOneTimePreKey?: string;
}

export interface KeyAuditEntry {
  action: string;
  resource: string;
  userId?: string;
  status: string;
  details: Record<string, any>;
  ipAddress?: string;
  createdAt: string;
}

export class KeyManager {
  constructor(httpClient: any);

  // Client-side crypto
  generateX25519KeyPair(): KeyPair;
  generateEd25519KeyPair(): KeyPair;
  sign(privateKeyHex: string, messageHex: string): string;
  generateKeySet(oneTimePreKeyCount?: number): KeySet;
  hkdf(inputKeyMaterial: Buffer, length: number, salt?: Buffer, info?: Buffer): Buffer;
  x25519(privateKeyHex: string, publicKeyHex: string): string;
  computeX3DH(identityKeyPrivate: string, ephemeralKeyPrivate: string, bundle: KeyBundle): Buffer;

  // API methods
  registerKeys(options: RegisterKeysOptions): Promise<any>;
  getBundle(targetUserId: string, requestingUserId?: string): Promise<KeyBundle>;
  rotateKeys(options: RotateKeysOptions): Promise<any>;
  backup(options: BackupOptions): Promise<any>;
  recover(userId: string): Promise<any>;
  revoke(userId: string, reason?: string): Promise<any>;
  verify(targetUserId: string): Promise<any>;
  list(options?: { status?: string; page?: number; limit?: number; sortBy?: string; sortOrder?: string }): Promise<any>;
  establishSharedSecret(options: SharedSecretOptions): Promise<SharedSecretResult>;
  getAuditLog(options?: { userId?: string; action?: string; resource?: string; status?: string; page?: number; limit?: number; startDate?: string; endDate?: string }): Promise<{ events: KeyAuditEntry[]; pagination: PaginationInfo }>;
}

export class AnchoraClient {
  constructor(config: AnchoraConfig);

  /** Key management operations (X3DH, backup, etc.) */
  readonly keys: KeyManager;

  // Legacy v1.0 Methods
  anchor(data: any, options?: AnchorOptions): Promise<AnchorResult>;
  verify(data: any, options?: VerifyOptions): Promise<VerifyResult>;
  getProof(hash: string): Promise<ProofResult>;
  getBatch(batchId: number): Promise<BatchResult>;
  anchorBatch(records: any[], options?: any): Promise<any>;

  // Webhook & Analytics Methods
  getWebhooks(options?: any): Promise<any>;
  retryWebhook(recordId: string): Promise<any>;
  getBatches(options?: any): Promise<any>;
  getBatchDetails(batchId: string): Promise<any>;
  getAnalytics(options?: any): Promise<any>;
  getAnalyticsSummary(): Promise<any>;

  // Utility Methods
  computeHash(data: any): string;
  verifyHash(data: any, expectedHash: string): boolean;

  encrypt(data: any, encryptionKey: string): Promise<EncryptionResult>;
  decrypt(
    encryptedData: string,
    encryptionKey: string,
    iv: string,
    authTag: string,
    salt: string,
    iterations?: number
  ): Promise<any>;
  generateEncryptionKey(length?: number): string;
  validateEncryptionKey(encryptionKey: string): void;

  anchorWithEncryption(
    data: any,
    encryptionKey: string,
    options?: AnchorOptions
  ): Promise<AnchorWithEncryptionResult>;

  verifyWithDecryption(
    encryptedData: string,
    encryptionKey: string,
    iv: string,
    authTag: string,
    salt: string,
    iterations: number,
    expectedHash: string
  ): Promise<VerifyWithDecryptionResult>;

  // Hybrid API v2.0 Methods
  anchorEncrypted(
    data: any,
    encryptionKey: string,
    options?: HybridAnchorOptions
  ): Promise<HybridAnchorResult>;

  anchorPlain(
    data: any,
    options?: HybridAnchorOptions
  ): Promise<HybridAnchorResult>;

  anchorHash(
    data: any,
    options?: HybridAnchorOptions
  ): Promise<HybridAnchorResult>;

  anchorSecure(
    data: any,
    encryptionKey: string,
    options?: HybridAnchorOptions
  ): Promise<HybridAnchorResult>;

  // CRUD Operations
  getRecord(recordId: string): Promise<RecordResult>;

  decryptRecord(
    recordId: string,
    encryptionKey: string
  ): Promise<DecryptRecordResult>;

  getRecordData(recordId: string): Promise<DecryptRecordResult>;

  updateMutableFields(
    recordId: string,
    updates: Record<string, any>,
    encryptionKey?: string,
    options?: { createVersion?: boolean }
  ): Promise<UpdateRecordResult>;

  updateRecordData(
    recordId: string,
    data: any,
    options?: { createVersion?: boolean }
  ): Promise<UpdateRecordResult>;

  searchRecords(
    field: string,
    value: any,
    options?: {
      mode?: 'hash' | 'plaintext';
      page?: number;
      limit?: number;
    }
  ): Promise<SearchRecordsResult>;

  deleteRecord(
    recordId: string,
    options?: {
      mode?: 'soft' | 'hard' | 'crypto' | 'complete';
      encryptionKey?: string;
      confirmDelete?: boolean;
    }
  ): Promise<DeleteRecordResult>;

  getRateLimitStatus(): Promise<RateLimitStatus>;

  getHealth(): Promise<any>;

  // File Operations
  hashFile(filePathOrBuffer: string | Buffer): Promise<string>;
  anchorFile(filePath: string, options?: any): Promise<any>;
  verifyFile(filePathOrBuffer: string | Buffer, expectedHash: string): Promise<any>;
  getFileUploadInfo(): Promise<any>;
}

export class HashService {
  static computeHash(data: any): string;
  static canonicalJSON(obj: any): string;
  static verifyHash(data: any, expectedHash: string): boolean;
}

export class EncryptionService {
  static encrypt(data: any, encryptionKey: string): Promise<EncryptionResult>;
  static decrypt(
    encryptedData: string,
    encryptionKey: string,
    iv: string,
    authTag: string,
    salt: string,
    iterations?: number
  ): Promise<any>;
  static generateKey(length?: number): string;
  static validateKey(encryptionKey: string): void;
}

export class AnchoraError extends Error {
  code: string;
  statusCode: number;
  constructor(message: string, code: string, statusCode: number);
}

export class ValidationError extends AnchoraError {
  constructor(message: string);
}

export class AuthenticationError extends AnchoraError {
  constructor(message: string);
}

export class NetworkError extends AnchoraError {
  constructor(message: string);
}

export class VerificationError extends AnchoraError {
  constructor(message: string);
}

export {
  AnchoraClient as default,
};
