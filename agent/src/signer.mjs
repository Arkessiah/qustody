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
const SESSION_CONTEXT = new TextEncoder().encode('qustody/session/v1');

export function seedPath(name) {
  return join(homedir(), '.config', 'qustody', name);
}

export function loadSeed(path = process.env.QUSTODY_SEED_FILE ?? seedPath('testnet-mldsa.seed')) {
  const seed = Buffer.from(readFileSync(path, 'utf8').trim(), 'hex');
  if (seed.length !== 32) throw new Error(`${path} must hold a 32-byte hex seed`);
  return seed;
}

const mlDsa65 = (bytes) => xdr.ScVal.scvVec([xdr.ScVal.scvSymbol('MlDsa65'), nativeToScVal(Buffer.from(bytes))]);

export function publicKeyOf(seed) {
  return ml_dsa65.keygen(seed).publicKey;
}

/** `PqKey::MlDsa65(pk)` as the contract expects it. */
export function pqKeyScVal(publicKey) {
  return mlDsa65(publicKey);
}

/**
 * The account signature, from the main key or from session `sessionId`. Both sign the Soroban
 * payload followed by the account address; a session also appends its id (u32, big-endian)
 * and uses its own FIPS 204 context, so neither can pass for the other.
 */
function accountSignature({ account, seed, sessionId }) {
  const { secretKey } = ml_dsa65.keygen(seed);
  const addressXdr = new Address(account).toScVal().toXDR();
  return (payload) => {
    if (sessionId === undefined) {
      const msg = Buffer.concat([Buffer.from(payload), addressXdr]);
      return mlDsa65(ml_dsa65.sign(msg, secretKey, { context: AUTH_CONTEXT }));
    }
    const id = Buffer.alloc(4);
    id.writeUInt32BE(sessionId);
    const msg = Buffer.concat([Buffer.from(payload), addressXdr, id]);
    const sig = ml_dsa65.sign(msg, secretKey, { context: SESSION_CONTEXT });
    // AccountSignature::Session(SessionSignature { id, sig }): struct fields as a sorted map.
    const fields = xdr.ScVal.scvMap([
      new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol('id'), val: xdr.ScVal.scvU32(sessionId) }),
      new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol('sig'), val: mlDsa65(sig) }),
    ]);
    return xdr.ScVal.scvVec([xdr.ScVal.scvSymbol('Session'), fields]);
  };
}

/** `authorizeEntry` for the account, signing with the main key or a session key. */
export function authorizer(opts) {
  const sign = accountSignature(opts);
  return (entry, _signer, validUntilLedger, networkPassphrase) =>
    authorizeEntry(entry, async (_preimage, payload) => ({ signatureScVal: sign(payload) }), validUntilLedger, networkPassphrase);
}

/** An x402 client signer for a Qustody account (main key, or session key with `sessionId`). */
export function qustodySigner(opts) {
  return {
    address: opts.account,
    // Required by the signer type; never used, because authorizeEntry below takes over.
    signAuthEntry: async () => {
      throw new Error('Qustody accounts sign through authorizeEntry');
    },
    authorizeEntry: authorizer(opts),
  };
}
