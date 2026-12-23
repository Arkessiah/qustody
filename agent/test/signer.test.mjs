// The agent must sign exactly the bytes the account contract verifies. These tests check the
// signer's message construction against the contract's own test vectors (made by
// client/scripts/gen-account-vectors.mjs and verified on the Rust side), and the shape of the
// signature value the contract decodes. Run: pnpm test (node:test, no extra dependencies).
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
import { xdr } from '@stellar/stellar-sdk';
import { AUTH_CONTEXT, SESSION_CONTEXT, accountSignature, signedMessage } from '../src/signer.mjs';

const dir = join(import.meta.dirname, '../../contracts/qustody-account/test-vectors');
const vector = (name) => new Uint8Array(readFileSync(join(dir, name)));
const [ADDR_A, ADDR_B] = readFileSync(join(dir, 'addresses.txt'), 'utf8').trim().split('\n');
const PAYLOAD = vector('payload.bin');
const PK_A = vector('mldsa65.a.pk.bin');
const verify = (sig, msg, context) => ml_dsa65.verify(sig, msg, PK_A, { context });

test('main-key message matches what the contract verifies', () => {
  assert.ok(verify(vector('mldsa65.a.sig.bin'), signedMessage(PAYLOAD, ADDR_A), AUTH_CONTEXT));
});

test('main-key message is bound to the account address', () => {
  assert.ok(!verify(vector('mldsa65.a.sig.bin'), signedMessage(PAYLOAD, ADDR_B), AUTH_CONTEXT));
});

test('session message matches the contract for sessions 0 and 1', () => {
  for (const id of [0, 1]) {
    assert.ok(verify(vector(`mldsa65.a.session${id}.sig.bin`), signedMessage(PAYLOAD, ADDR_A, id), SESSION_CONTEXT), `session ${id}`);
  }
});

test('a session signature does not pass for another id, another account or the main key', () => {
  const sig = vector('mldsa65.a.session0.sig.bin');
  assert.ok(!verify(sig, signedMessage(PAYLOAD, ADDR_A, 1), SESSION_CONTEXT));
  assert.ok(!verify(sig, signedMessage(PAYLOAD, ADDR_B, 0), SESSION_CONTEXT));
  assert.ok(!verify(sig, signedMessage(PAYLOAD, ADDR_A), AUTH_CONTEXT));
  assert.ok(verify(vector('mldsa65.a.session0.at-b.sig.bin'), signedMessage(PAYLOAD, ADDR_B, 0), SESSION_CONTEXT));
});

test('the session id is a big-endian u32 after the address', () => {
  const msg = signedMessage(PAYLOAD, ADDR_A, 0x01020304);
  assert.deepEqual([...msg.subarray(msg.length - 4)], [1, 2, 3, 4]);
  assert.equal(msg.length, signedMessage(PAYLOAD, ADDR_A).length + 4);
});

// The seed behind key a in the vectors (TEST-ONLY, public).
const SEED_A = Uint8Array.from({ length: 32 }, (_, i) => i + 1);
const bytesOf = (val) => val.bytes.value;

test('a fresh main-key signature verifies and encodes as AccountSignature::MlDsa65', () => {
  const val = accountSignature({ account: ADDR_A, seed: SEED_A })(PAYLOAD);
  const [tag, sig] = val.vec;
  assert.equal(String(tag.sym), 'MlDsa65');
  assert.equal(bytesOf(sig).length, 3309);
  assert.ok(verify(bytesOf(sig), signedMessage(PAYLOAD, ADDR_A), AUTH_CONTEXT));
});

test('a fresh session signature encodes as AccountSignature::Session { id, sig }', () => {
  const val = accountSignature({ account: ADDR_A, seed: SEED_A, sessionId: 7 })(PAYLOAD);
  const [tag, fields] = val.vec;
  assert.equal(String(tag.sym), 'Session');
  // Soroban decodes a struct from a map whose keys are its field names in sorted order.
  assert.deepEqual(fields.map.map((e) => String(e.key.sym)), ['id', 'sig']);
  assert.equal(fields.map[0].val.u32, 7);
  const [level, sig] = fields.map[1].val.vec;
  assert.equal(String(level.sym), 'MlDsa65');
  assert.ok(verify(bytesOf(sig), signedMessage(PAYLOAD, ADDR_A, 7), SESSION_CONTEXT));
  // And it survives an XDR round trip unchanged.
  assert.deepEqual(xdr.ScVal.fromXDR(val.toXDR()).toXDR(), val.toXDR());
});
