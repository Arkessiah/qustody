// Test vectors for the custody account.
//
// __check_auth verifies ML-DSA over the 32-byte Soroban payload followed by the account's
// address (ScVal XDR), under the FIPS 204 context "qustody/auth/v2". The tests deploy the
// account at fixed addresses so the vectors can include them; the payload is a fixed hash so
// the vectors are stable. On a real network the host computes the payload from the network
// id, nonce, expiry and invocation.
//
// Keys come from fixed public seeds: TEST-ONLY, never use them for funds.
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ml_dsa65, ml_dsa87 } from '@noble/post-quantum/ml-dsa.js';
import { Address, StrKey } from '@stellar/stellar-sdk';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, '..', '..', 'contracts', 'qustody-account', 'test-vectors');
mkdirSync(outDir, { recursive: true });
const out = (name, bytes) => writeFileSync(join(outDir, name), bytes);

const enc = new TextEncoder();
const AUTH = enc.encode('qustody/auth/v2');
const ROTATE = enc.encode('qustody/rotate/v1');
const SESSION = enc.encode('qustody/session/v1');

// Two fixed contract addresses: the account under test lives at A; B holds the same key to
// show that a signature for A is worthless at B.
const addr = (fill) => StrKey.encodeContract(Buffer.alloc(32, fill));
const ADDR = { a: addr(0xa1), b: addr(0xb2) };
const addrXdr = (strkey) => new Address(strkey).toScVal().toXDR();
writeFileSync(join(outDir, 'addresses.txt'), `${ADDR.a}\n${ADDR.b}\n`);

const payload = createHash('sha256').update('qustody:test-payload:v1').digest();
out('payload.bin', payload);
const authMsg = (strkey) => Buffer.concat([payload, addrXdr(strkey)]);
// Session signatures also cover the session id, as 4 big-endian bytes.
const sessionMsg = (strkey, id) => {
  const idBytes = Buffer.alloc(4);
  idBytes.writeUInt32BE(id);
  return Buffer.concat([payload, addrXdr(strkey), idBytes]);
};

const seeds = {
  a: Uint8Array.from({ length: 32 }, (_, i) => i + 1),
  b: Uint8Array.from({ length: 32 }, (_, i) => 255 - i),
};
const sign = (alg, sk, msg, context) => alg.sign(msg, sk, { context, extraEntropy: false });

for (const [level, alg] of Object.entries({ mldsa65: ml_dsa65, mldsa87: ml_dsa87 })) {
  const keys = Object.fromEntries(Object.entries(seeds).map(([who, seed]) => [who, alg.keygen(seed)]));
  for (const [who, { publicKey, secretKey }] of Object.entries(keys)) {
    out(`${level}.${who}.pk.bin`, publicKey);
    // Authorizations for the account at A, signed by key `who`.
    const sig = sign(alg, secretKey, authMsg(ADDR.a), AUTH);
    if (!alg.verify(sig, authMsg(ADDR.a), publicKey, { context: AUTH })) throw new Error('self-check failed');
    out(`${level}.${who}.sig.bin`, sig);
    out(`${level}.${who}.wrongctx.sig.bin`, sign(alg, secretKey, authMsg(ADDR.a), enc.encode('qustody')));
    // Proof that key `who` is held, for rotating the account at A to it.
    out(`${level}.${who}.rotate-proof.bin`, sign(alg, secretKey, addrXdr(ADDR.a), ROTATE));
    // Key `who` acting as session 0 or 1 of the account at A, and as session 0 at B.
    for (const id of [0, 1]) out(`${level}.${who}.session${id}.sig.bin`, sign(alg, secretKey, sessionMsg(ADDR.a, id), SESSION));
    out(`${level}.${who}.session0.at-b.sig.bin`, sign(alg, secretKey, sessionMsg(ADDR.b, 0), SESSION));
  }
  console.log(`${level}: vectors for keys a and b`);
}
console.log(`account addresses: A=${ADDR.a} B=${ADDR.b}`);
