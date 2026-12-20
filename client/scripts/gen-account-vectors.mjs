// Test vectors for the custody account's __check_auth.
//
// The account verifies ML-DSA over the 32-byte Soroban signature payload with the FIPS 204
// context "qustody/auth/v1". Here the payload is a fixed hash so the vectors are stable;
// on a real network the host computes it from the network id, nonce, expiry and invocation.
//
// Keys come from fixed public seeds: TEST-ONLY, never use them for funds.
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ml_dsa65, ml_dsa87 } from '@noble/post-quantum/ml-dsa.js';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, '..', '..', 'contracts', 'qustody-account', 'test-vectors');
mkdirSync(outDir, { recursive: true });

const enc = new TextEncoder();
const AUTH_CONTEXT = enc.encode('qustody/auth/v1');
const payload = createHash('sha256').update('qustody:test-payload:v1').digest();
writeFileSync(join(outDir, 'payload.bin'), payload);

const seeds = {
  a: Uint8Array.from({ length: 32 }, (_, i) => i + 1),
  b: Uint8Array.from({ length: 32 }, (_, i) => 255 - i),
};
const levels = { mldsa65: ml_dsa65, mldsa87: ml_dsa87 };

for (const [level, alg] of Object.entries(levels)) {
  for (const [who, seed] of Object.entries(seeds)) {
    const { publicKey, secretKey } = alg.keygen(seed);
    const sign = (context) => alg.sign(payload, secretKey, { context, extraEntropy: false });
    const auth = sign(AUTH_CONTEXT);
    if (!alg.verify(auth, payload, publicKey, { context: AUTH_CONTEXT })) throw new Error('self-check failed');
    writeFileSync(join(outDir, `${level}.${who}.pk.bin`), publicKey);
    writeFileSync(join(outDir, `${level}.${who}.sig.bin`), auth);
    // Same key and payload, different context: must be rejected by the account.
    writeFileSync(join(outDir, `${level}.${who}.wrongctx.sig.bin`), sign(enc.encode('qustody')));
  }
  console.log(`${level}: vectors for keys a and b`);
}
