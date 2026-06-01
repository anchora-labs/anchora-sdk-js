import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const sdk = require('./index.js');

export const AnchoraClient = sdk.AnchoraClient;
export const HashService = sdk.HashService;
export const EncryptionService = sdk.EncryptionService;
export const KeyManager = sdk.KeyManager;
export const AnchoraError = sdk.AnchoraError;
export const ValidationError = sdk.ValidationError;
export const AuthenticationError = sdk.AuthenticationError;
export const NetworkError = sdk.NetworkError;
export const VerificationError = sdk.VerificationError;
export default sdk.AnchoraClient;
