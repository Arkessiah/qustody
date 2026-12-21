// Shared pieces of the Qustody client: the ML-DSA key on disk and the signer that turns a
// Soroban authorization entry into one the custody account accepts.
import { randomBytes } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { ml_dsa65, ml_dsa87 } from '@noble/post-quantum/ml-dsa.js';
import { Address, authorizeEntry, nativeToScVal, xdr } from '@stellar/stellar-sdk';

// Must match AUTH_CONTEXT in contracts/qustody-account/src/lib.rs.
export const AUTH_CONTEXT = new TextEncoder().encode('qustody/auth/v2');

export const LEVELS = {
  65: { alg: ml_dsa65, variant: 'MlDsa65' },
  87: { alg: ml_dsa87, variant: 'MlDsa87' },
};

// The seed lives outside the repository. Anyone holding it controls the account.
export function seedPath() {
  return process.env.QUSTODY_SEED_FILE ?? join(homedir(), '.config', 'qustody', 'testnet-mldsa.seed');
}

/** Create a 32-byte seed with mode 0600, or refuse if one already exists. */
export function createSeed(path = seedPath()) {
  if (existsSync(path)) throw new Error(`${path} already exists; refusing to overwrite a key`);
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  writeFileSync(path, randomBytes(32).toString('hex') + '\n', { mode: 0o600, flag: 'wx' });
  chmodSync(path, 0o600);
  return path;
}

export function loadKey(level, path = seedPath()) {
  const spec = LEVELS[level];
  if (!spec) throw new Error(`unsupported ML-DSA level ${level}; use 65 or 87`);
  const seed = Buffer.from(readFileSync(path, 'utf8').trim(), 'hex');
  if (seed.length !== 32) throw new Error(`${path} must hold a 32-byte hex seed`);
  const { publicKey, secretKey } = spec.alg.keygen(seed);
  return { level, ...spec, publicKey, secretKey };
}

/** `PqKey` / `PqSignature` are tuple enums: Soroban encodes them as vec[symbol, bytes]. */
export function pqEnumScVal(variant, bytes) {
  return xdr.ScVal.scvVec([xdr.ScVal.scvSymbol(variant), nativeToScVal(Buffer.from(bytes))]);
}

/**
 * Sign every authorization entry whose credentials name `account` with the ML-DSA key.
 * Entries for other addresses are returned unchanged. The payload the SDK hands to the
 * callback is sha256 of the network id, nonce, expiry ledger and invocation tree, which is
 * exactly what the host passes to `__check_auth`; the account verifies it followed by its
 * own address, so the signature is valid for this account only.
 */
export async function signAccountAuth(entries, { account, key, validUntilLedger, networkPassphrase }) {
  let signed = 0;
  const out = [];
  for (const entry of entries) {
    const addressCreds = addressCredentials(entry.credentials);
    const isOurs = addressCreds !== null && Address.fromScAddress(addressCreds.address).toString() === account;
    if (!isOurs) {
      out.push(entry);
      continue;
    }
    out.push(
      await authorizeEntry(
        entry,
        async (_preimage, payload) => {
          const msg = Buffer.concat([Buffer.from(payload), accountAddressXdr(account)]);
          const sig = key.alg.sign(msg, key.secretKey, { context: AUTH_CONTEXT });
          return { signatureScVal: pqEnumScVal(key.variant, sig) };
        },
        validUntilLedger,
        networkPassphrase,
      ),
    );
    signed++;
  }
  if (signed === 0) throw new Error(`no authorization entry asks for ${account}`);
  return out;
}

/** The account address as the contract appends it: ScVal XDR. */
export function accountAddressXdr(account) {
  return new Address(account).toScVal().toXDR();
}

// Address-based credential variants (SDK 17 XDR). Source-account credentials need no
// signature from us: the transaction envelope already covers them.
function addressCredentials(credentials) {
  switch (credentials.type) {
    case 'sorobanCredentialsAddress':
      return credentials.address;
    case 'sorobanCredentialsAddressV2':
      return credentials.addressV2;
    case 'sorobanCredentialsAddressWithDelegates':
      return credentials.addressWithDelegates.addressCredentials;
    default:
      return null;
  }
}

/**
 * Submit an invokeHostFunction operation through OpenZeppelin Channels, which pays the fee
 * from its own pool. Channels uses `auth` exactly as given (it only falls back to the
 * simulation's auth when none is passed), so entries signed with ML-DSA stay valid.
 */
export async function submitViaChannels(op, auth, url) {
  const keyFile = process.env.QUSTODY_CHANNELS_KEY_FILE ?? join(homedir(), '.config', 'qustody', 'channels-testnet.key');
  const apiKey = readFileSync(keyFile, 'utf8').trim();
  const func = op.body.invokeHostFunctionOp.hostFunction.toXdr('base64');
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ params: { func, auth: auth.map((a) => a.toXdr('base64')) } }),
    signal: AbortSignal.timeout(60_000),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.success) {
    throw new Error(`Channels rejected the transaction (HTTP ${res.status}): ${JSON.stringify(body)}`);
  }
  return body.data;
}
