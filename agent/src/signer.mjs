// An x402 client signer for a Qustody account: the payer is the contract address and the
// authorization is an ML-DSA signature over the Soroban payload followed by that address,
// exactly what the account's __check_auth verifies. The x402 Stellar client accepts a custom
// `authorizeEntry`, so the rest of the protocol stays the stock implementation.
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
import { Address, authorizeEntry, nativeToScVal, xdr } from '@stellar/stellar-sdk';

const AUTH_CONTEXT = new TextEncoder().encode('qustody/auth/v2');

export function loadSeed(path = process.env.QUSTODY_SEED_FILE ?? join(homedir(), '.config', 'qustody', 'testnet-mldsa.seed')) {
  const seed = Buffer.from(readFileSync(path, 'utf8').trim(), 'hex');
  if (seed.length !== 32) throw new Error(`${path} must hold a 32-byte hex seed`);
  return seed;
}

export function qustodySigner({ account, seed }) {
  const { secretKey } = ml_dsa65.keygen(seed);
  const addressXdr = new Address(account).toScVal().toXDR();
  return {
    address: account,
    // Required by the signer type; never used, because authorizeEntry below takes over.
    signAuthEntry: async () => {
      throw new Error('Qustody accounts sign through authorizeEntry');
    },
    authorizeEntry: (entry, _signer, validUntilLedger, networkPassphrase) =>
      authorizeEntry(
        entry,
        async (_preimage, payload) => {
          const msg = Buffer.concat([Buffer.from(payload), addressXdr]);
          const sig = ml_dsa65.sign(msg, secretKey, { context: AUTH_CONTEXT });
          return { signatureScVal: xdr.ScVal.scvVec([xdr.ScVal.scvSymbol('MlDsa65'), nativeToScVal(sig)]) };
        },
        validUntilLedger,
        networkPassphrase,
      ),
  };
}
