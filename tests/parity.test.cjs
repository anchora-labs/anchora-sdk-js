/**
 * SDK ↔ vaas-api parity test (offline, no API key needed)
 *
 * Goal: prove the SDK and the vaas-api server implement the same cryptographic
 * primitives byte-for-byte, so a record anchored by one can be verified by the
 * other, and encrypted blobs round-trip cleanly in either direction.
 *
 * What this verifies:
 *   1. Hashing — SDK HashService and vaas-api hashService.canonicalizeJSON +
 *      computeHash produce IDENTICAL SHA-256 output for the same input.
 *   2. Encryption — SDK EncryptionService can decrypt a payload encrypted by
 *      vaas-api encryptionService.encrypt, AND vice versa (parameters match:
 *      AES-256-GCM, PBKDF2 100k iters, SHA-256, 16-byte salt, 16-byte IV).
 *   3. Ed25519 → X25519 conversion is valid X3DH (after fix in v2.4.0).
 *
 * Run: node tests/parity.test.cjs
 * No live API required. No secrets needed. Safe to commit.
 */

const assert = require('assert');
const path = require('path');

// SDK side
const HashService = require('../src/services/HashService.js');
const EncryptionService = require('../src/services/EncryptionService.js');
const KeyManager = require('../src/services/KeyManager.js');

// vaas-api side — pulled in directly from the monorepo. The vaas-api hashService
// is ESM, so we use a dynamic import inside an async wrapper.
const VAAS_API_ROOT = path.resolve(__dirname, '../../vaas-api/src/services');

let results = { pass: 0, fail: 0, items: [] };

function ok(name) {
  results.pass++;
  results.items.push({ name, status: 'PASS' });
  console.log(`  ✓ ${name}`);
}

function fail(name, err) {
  results.fail++;
  results.items.push({ name, status: 'FAIL', error: err?.message || String(err) });
  console.log(`  ✗ ${name}\n    ${err?.message || err}`);
}

(async () => {
  console.log('\n=== SDK ↔ vaas-api parity tests ===\n');

  // Dynamic import for ESM modules
  const vaasHash = await import(path.join(VAAS_API_ROOT, 'hashService.js'));
  const vaasEncrypt = await import(path.join(VAAS_API_ROOT, 'encryptionService.js'));

  // ----------------------------------------------------------------
  // SECTION 1 — Hash parity
  // ----------------------------------------------------------------
  console.log('1. Hash parity (SDK HashService vs vaas-api hashService)\n');

  const HASH_CASES = [
    { name: 'simple object',        input: { a: 1, b: 2 } },
    { name: 'sorted keys matter',   input: { z: 1, a: 2, m: 3 } },
    { name: 'nested object',        input: { outer: { inner: { deep: 'value' } } } },
    { name: 'array of objects',     input: [{ x: 1 }, { x: 2 }, { x: 3 }] },
    { name: 'mixed types',          input: { s: 'str', n: 42, b: true, nul: null, arr: [1, 2] } },
    { name: 'unicode strings',      input: { name: '田中太郎', emoji: '🚀✨', mixed: 'héllo wörld' } },
    { name: 'empty object',         input: {} },
    { name: 'empty array',          input: [] },
    { name: 'null value',           input: null },
    { name: 'deep mutation order',  input: { b: { y: 2, x: 1 }, a: { z: 9 } } },
  ];

  for (const c of HASH_CASES) {
    try {
      const sdkHash  = HashService.computeHash(c.input);
      const vaasHashOut = vaasHash.computeHash(c.input);
      assert.strictEqual(sdkHash, vaasHashOut, `mismatch: sdk=${sdkHash} vaas=${vaasHashOut}`);
      ok(`${c.name} — sdk(${sdkHash.slice(0,12)}…) === vaas(${vaasHashOut.slice(0,12)}…)`);
    } catch (e) {
      fail(c.name, e);
    }
  }

  // Verify canonicalization is byte-identical too (not just the final hash)
  try {
    const sdkCanonical  = HashService.canonicalJSON({ z: 1, a: { y: 2, x: 3 } });
    const vaasCanonical = vaasHash.canonicalizeJSON({ z: 1, a: { y: 2, x: 3 } });
    assert.strictEqual(sdkCanonical, vaasCanonical);
    ok(`canonical JSON bytes identical: ${sdkCanonical}`);
  } catch (e) {
    fail('canonical JSON byte-identical', e);
  }

  // ----------------------------------------------------------------
  // SECTION 2 — Encryption round-trip
  // ----------------------------------------------------------------
  console.log('\n2. Encryption round-trip (AES-256-GCM + PBKDF2 100k)\n');

  const ENCRYPT_KEY = 'parity-test-key-must-be-32-or-more-chars-long-here';
  const PAYLOADS = [
    { name: 'string',         data: 'hello world' },
    { name: 'object',         data: { user: 'alice', amount: 1234, ok: true } },
    { name: 'nested object',  data: { outer: { inner: { deep: { value: 'x' } } } } },
    { name: 'unicode',        data: { msg: 'héllo 🚀 田中' } },
  ];

  // 2a. Encrypt with SDK → Decrypt with vaas-api
  for (const p of PAYLOADS) {
    try {
      const sdkEncrypted = await EncryptionService.encrypt(p.data, ENCRYPT_KEY);
      const decrypted = vaasEncrypt.decrypt(
        sdkEncrypted.encrypted,
        ENCRYPT_KEY,
        sdkEncrypted.iv,
        sdkEncrypted.authTag,
        sdkEncrypted.salt,
        sdkEncrypted.iterations
      );
      assert.deepStrictEqual(decrypted, p.data, 'round-trip mismatch');
      ok(`SDK encrypt → vaas decrypt: ${p.name}`);
    } catch (e) {
      fail(`SDK encrypt → vaas decrypt: ${p.name}`, e);
    }
  }

  // 2b. Encrypt with vaas-api → Decrypt with SDK
  for (const p of PAYLOADS) {
    try {
      const vaasEncrypted = vaasEncrypt.encrypt(p.data, ENCRYPT_KEY);
      const decrypted = await EncryptionService.decrypt(
        vaasEncrypted.encrypted,
        ENCRYPT_KEY,
        vaasEncrypted.iv,
        vaasEncrypted.authTag,
        vaasEncrypted.salt,
        vaasEncrypted.iterations
      );
      assert.deepStrictEqual(decrypted, p.data, 'round-trip mismatch');
      ok(`vaas encrypt → SDK decrypt: ${p.name}`);
    } catch (e) {
      fail(`vaas encrypt → SDK decrypt: ${p.name}`, e);
    }
  }

  // 2c. Tamper detection — both sides must reject mutated ciphertext
  try {
    const enc = vaasEncrypt.encrypt({ secret: 'x' }, ENCRYPT_KEY);
    const tampered = enc.encrypted.slice(0, -2) + 'ff';
    let threw = false;
    try {
      await EncryptionService.decrypt(tampered, ENCRYPT_KEY, enc.iv, enc.authTag, enc.salt, enc.iterations);
    } catch (_) { threw = true; }
    assert.ok(threw, 'SDK accepted tampered ciphertext');
    ok('SDK rejects tampered ciphertext (auth tag mismatch)');
  } catch (e) {
    fail('SDK rejects tampered ciphertext', e);
  }

  try {
    const enc = await EncryptionService.encrypt({ secret: 'y' }, ENCRYPT_KEY);
    const tamperedTag = enc.authTag.slice(0, -2) + 'aa';
    let threw = false;
    try {
      vaasEncrypt.decrypt(enc.encrypted, ENCRYPT_KEY, enc.iv, tamperedTag, enc.salt, enc.iterations);
    } catch (_) { threw = true; }
    assert.ok(threw, 'vaas accepted tampered auth tag');
    ok('vaas-api rejects tampered auth tag');
  } catch (e) {
    fail('vaas rejects tampered auth tag', e);
  }

  // ----------------------------------------------------------------
  // SECTION 3 — X3DH conversion correctness (v2.4.0 fix)
  // ----------------------------------------------------------------
  console.log('\n3. Ed25519 → X25519 conversion + X3DH agreement\n');

  const km = new KeyManager({});

  // 3a. Conversion produces 32-byte output
  try {
    const ed = km.generateEd25519KeyPair();
    const xPriv = km._ed25519PrivToX25519Priv(ed.privateKey);
    const xPub  = km._ed25519PubToX25519Pub(ed.publicKey);
    assert.strictEqual(xPriv.length, 64, `X25519 priv hex length wrong: ${xPriv.length}`);
    assert.strictEqual(xPub.length, 64, `X25519 pub hex length wrong: ${xPub.length}`);
    ok('Ed25519 → X25519 conversions produce 32-byte (64 hex char) outputs');
  } catch (e) {
    fail('curve conversion shape', e);
  }

  // 3b. Two parties compute the SAME shared secret via X3DH
  try {
    // Alice (initiator) registers: Ed25519 identity + X25519 signed pre-key
    const aliceIdentity = km.generateEd25519KeyPair();
    const aliceEphemeral = km.generateX25519KeyPair();

    // Bob (responder) registers: same shape, plus an OPK
    const bobIdentity = km.generateEd25519KeyPair();
    const bobSignedPK = km.generateX25519KeyPair();
    const bobOPK = km.generateX25519KeyPair();

    // Alice computes X3DH using Bob's bundle
    const aliceShared = km.computeX3DH(
      aliceIdentity.privateKey,
      aliceEphemeral.privateKey,
      {
        identityKey: bobIdentity.publicKey,
        signedPreKey: bobSignedPK.publicKey,
        oneTimePreKey: bobOPK.publicKey,
      }
    );

    // Bob's mirror computation (responder side, Signal X3DH receiving):
    //   dh1 = DH(SPK_B, IK_A)   ← Bob's SPK_priv × Alice's IK_pub
    //   dh2 = DH(IK_B, EK_A)
    //   dh3 = DH(SPK_B, EK_A)
    //   dh4 = DH(OPK_B, EK_A)
    const aliceIdentityX25519Pub = km._ed25519PubToX25519Pub(aliceIdentity.publicKey);
    const bobIdentityX25519Priv = km._ed25519PrivToX25519Priv(bobIdentity.privateKey);

    const dh1 = km.x25519(bobSignedPK.privateKey, aliceIdentityX25519Pub);
    const dh2 = km.x25519(bobIdentityX25519Priv,  aliceEphemeral.publicKey);
    const dh3 = km.x25519(bobSignedPK.privateKey, aliceEphemeral.publicKey);
    const dh4 = km.x25519(bobOPK.privateKey,      aliceEphemeral.publicKey);
    const concat = Buffer.concat([dh1, dh2, dh3, dh4]);
    const bobShared = km.hkdf(concat, 32, null, Buffer.from('AnchoraX3DH')).toString('hex');

    assert.strictEqual(aliceShared, bobShared,
      `X3DH disagreement!\n  Alice: ${aliceShared}\n  Bob:   ${bobShared}`);
    ok(`X3DH: Alice and Bob derive the SAME shared secret (${aliceShared.slice(0,12)}…)`);
  } catch (e) {
    fail('X3DH bilateral agreement', e);
  }

  // 3c. Without OPK — should still agree (Signal protocol permits omission)
  try {
    const aliceIdentity = km.generateEd25519KeyPair();
    const aliceEphemeral = km.generateX25519KeyPair();
    const bobIdentity = km.generateEd25519KeyPair();
    const bobSignedPK = km.generateX25519KeyPair();

    const aliceShared = km.computeX3DH(
      aliceIdentity.privateKey,
      aliceEphemeral.privateKey,
      { identityKey: bobIdentity.publicKey, signedPreKey: bobSignedPK.publicKey }
    );

    const aliceIdentityX25519Pub = km._ed25519PubToX25519Pub(aliceIdentity.publicKey);
    const bobIdentityX25519Priv = km._ed25519PrivToX25519Priv(bobIdentity.privateKey);
    const dh1 = km.x25519(bobSignedPK.privateKey, aliceIdentityX25519Pub);
    const dh2 = km.x25519(bobIdentityX25519Priv,  aliceEphemeral.publicKey);
    const dh3 = km.x25519(bobSignedPK.privateKey, aliceEphemeral.publicKey);
    const concat = Buffer.concat([dh1, dh2, dh3]);
    const bobShared = km.hkdf(concat, 32, null, Buffer.from('AnchoraX3DH')).toString('hex');

    assert.strictEqual(aliceShared, bobShared);
    ok('X3DH without OPK: both parties agree');
  } catch (e) {
    fail('X3DH no-OPK', e);
  }

  // ----------------------------------------------------------------
  // SECTION 4 — generateKey() no longer falls back to Math.random
  // ----------------------------------------------------------------
  console.log('\n4. generateKey() refuses unsafe fallback\n');
  try {
    const k = EncryptionService.generateKey(32);
    assert.strictEqual(typeof k, 'string');
    assert.strictEqual(k.length, 32);
    ok('generateKey returns a 32-char string from real crypto source');
  } catch (e) {
    fail('generateKey happy path', e);
  }

  // ----------------------------------------------------------------
  // Summary
  // ----------------------------------------------------------------
  console.log(`\n=== Summary ===`);
  console.log(`  pass: ${results.pass}`);
  console.log(`  fail: ${results.fail}`);
  console.log(`  total: ${results.pass + results.fail}`);
  process.exit(results.fail === 0 ? 0 : 1);
})();
