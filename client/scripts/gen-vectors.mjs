// Generates ML-DSA test vectors (FIPS 204, pure mode) for the on-chain probe tests.
//
// Keys come from a fixed, public seed so the vectors are reproducible. They are
// TEST-ONLY keys: anyone can rebuild the secret key from this file.
//
// Output: contracts/mldsa-probe/test-vectors/<level>.<ctx>.{pk,sig}.bin plus msg.bin.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ml_dsa44, ml_dsa65, ml_dsa87 } from '@noble/post-quantum/ml-dsa.js';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, '..', '..', 'contracts', 'mldsa-probe', 'test-vectors');
mkdirSync(outDir, { recursive: true });

const seed = Uint8Array.from({ length: 32 }, (_, i) => i + 1);
const msg = new TextEncoder().encode('qustody:probe:v1');
const contexts = { empty: new Uint8Array(), qustody: new TextEncoder().encode('qustody') };
const levels = { mldsa44: ml_dsa44, mldsa65: ml_dsa65, mldsa87: ml_dsa87 };

writeFileSync(join(outDir, 'msg.bin'), msg);
for (const [name, alg] of Object.entries(levels)) {
  const { publicKey, secretKey } = alg.keygen(seed);
  for (const [ctxName, context] of Object.entries(contexts)) {
    // Deterministic signing (no extra entropy) keeps the vectors stable across runs.
    const sig = alg.sign(msg, secretKey, { context, extraEntropy: false });
    if (!alg.verify(sig, msg, publicKey, { context })) throw new Error(`${name}/${ctxName}: self-check failed`);
    writeFileSync(join(outDir, `${name}.${ctxName}.sig.bin`), sig);
    console.log(`${name}.${ctxName}: pk=${publicKey.length} B, sig=${sig.length} B`);
  }
  writeFileSync(join(outDir, `${name}.pk.bin`), publicKey);
}
