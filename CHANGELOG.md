# Changelog

All notable changes to this project will be documented in this file.

## [2.4.0] - 2026-05-29

### Security — BREAKING

- **Fixed X3DH key agreement (was insecure in 2.3.0)** — The identity key
  is generated as Ed25519 (required by the server's signed-pre-key
  signature protocol), but X3DH's `dh1` and `dh2` require X25519 inputs.
  Previous versions used the raw Ed25519 bytes as if they were X25519,
  producing a "shared secret" that did not have X3DH's intended security
  properties. Two parties using the broken SDK would have agreed on the
  *same wrong value* and interoperated, so encrypted messages flowed, but
  forward secrecy and authentication did not hold. Fixed by adding the
  standard Signal/XEdDSA Ed25519→X25519 conversion (via `@noble/curves`)
  inside `KeyManager.computeX3DH`. **Any sessions established with 2.3.0
  should be re-established with 2.4.0.**

- **Removed insecure `Math.random()` fallback** — `EncryptionService.
  generateKey()` previously fell back to `Math.random()` when neither
  `crypto.randomBytes()` nor `window.crypto.getRandomValues()` was
  available. That produces predictable keys. v2.4.0 throws an explicit
  error in that environment instead of silently generating weak keys.

### Changed — wire format

- `HashService.computeHash(data)` now routes ALL input types through
  `canonicalJSON` (matching the vaas-api server byte-for-byte). The
  previous code short-circuited strings/primitives, which made the SDK
  disagree with the server on edge cases (e.g. `null`, primitive values).
  Tests confirm `sdk.computeHash(x) === vaasApi.computeHash(x)` for all
  inputs (see `tests/parity.test.cjs`).

- `HashService.computeHash` now rejects only `undefined` (was rejecting
  null, 0, false, '' too). Hashing those is now legal and matches the
  server's behaviour.

### Dependencies

- **Added** `@noble/curves@^1.9.7` (audited, ~30KB) — for Ed25519↔X25519
  conversion in X3DH.
- **Removed** `crypto-js` — was listed but never imported in src/.
  Shipped dead weight.

### Removed

- `src/errors/DataChainError.js` — was byte-identical to AnchoraError.js
  and never exported. Dead code.
- All files under `tests/` from v2.3.0 — they contained hardcoded
  production-tier API keys committed to the public repository. Keys
  rotated; the only test file now is `tests/parity.test.cjs` which uses
  no API keys and runs entirely offline.

### Added

- `tests/parity.test.cjs` — 25-assertion offline test suite that proves
  the SDK and vaas-api implement identical hashing + AES-256-GCM
  encryption (round-trip in both directions). Run via `npm test`. No
  live API or secret needed.
- `KeyManager._ed25519PrivToX25519Priv` and `KeyManager._
  ed25519PubToX25519Pub` — helpers for the XEdDSA conversion, exposed
  as internal but stable.

### Upgrade notes for users on 2.3.0

1. `npm install @anchora/sdk@^2.4.0` (drops crypto-js, adds @noble/curves).
2. If you used `establishSharedSecret()` or `computeX3DH()` directly in
   2.3.0, the shared secret derivation has changed — re-do the key
   exchange with both peers on 2.4.0+.
3. If you called `HashService.computeHash(null)` and caught the error,
   that call now succeeds (returns the SHA-256 of `"null"`).
4. Confirm no environment where `crypto.randomBytes()` /
   `window.crypto.getRandomValues()` are unavailable — `generateKey()`
   now throws there.

---

## [2.1.0] - 2024-02-20

### Added
- Hybrid API v2.0 with multiple anchor modes (anchorEncrypted, anchorPlain, anchorHash, anchorSecure)
- File operations (hashFile, anchorFile, verifyFile)
- CRUD operations (updateMutableFields, deleteRecord)
- Enhanced encryption support (AES-256-GCM with PBKDF2)
- TypeScript type definitions for better developer experience
- Comprehensive error handling with custom error classes
- Canonical JSON hashing for deterministic results
- Retry logic with exponential backoff

### Changed
- Improved documentation with real-world examples
- Enhanced API response formatting
- Better error messages with detailed context

### Fixed
- Hash consistency across different data types
- Error handling for network failures

## [2.0.0] - 2024-01-15

### Added
- Initial SDK release
- Core anchor and verify methods
- Merkle proof generation
- Batch retrieval functionality
- Basic encryption support
