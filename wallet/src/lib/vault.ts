// The ML-DSA seed is the account's only key. It is kept in localStorage encrypted with a
// key derived from the user's password (PBKDF2-SHA256, AES-256-GCM); the plain seed only
// exists in memory while the wallet is unlocked.
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';

const STORAGE_KEY = 'qustody.vault.v1';
const PBKDF2_ITERATIONS = 600_000;

interface StoredVault {
  v: 1;
  salt: string;
  iv: string;
  ct: string;
  /**
   * Set once the key has been rotated: the address then no longer follows from the key. It is
   * public, so it is stored in the clear.
   */
  account?: string;
}

export interface OpenedVault {
  seed: Uint8Array;
  account?: string;
}

export interface MlDsaKey {
  seed: Uint8Array;
  publicKey: Uint8Array;
  secretKey: Uint8Array;
}

export function newSeed(): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(32));
}

export function keyFromSeed(seed: Uint8Array): MlDsaKey {
  if (seed.length !== 32) throw new Error('seed must be 32 bytes');
  const { publicKey, secretKey } = ml_dsa65.keygen(seed);
  return { seed, publicKey, secretKey };
}

export function hasVault(): boolean {
  return localStorage.getItem(STORAGE_KEY) !== null;
}

export async function saveVault(seed: Uint8Array, password: string, account?: string): Promise<void> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const aes = await deriveAesKey(password, salt);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aes, new Uint8Array(seed)));
  const stored: StoredVault = { v: 1, salt: toHex(salt), iv: toHex(iv), ct: toHex(ct), ...(account ? { account } : {}) };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
}

/** Throws on a wrong password (AES-GCM authentication fails). */
export async function openVault(password: string): Promise<OpenedVault> {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) throw new Error('no wallet on this device');
  const stored = JSON.parse(raw) as StoredVault;
  const aes = await deriveAesKey(password, fromHex(stored.salt));
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromHex(stored.iv) }, aes, fromHex(stored.ct));
  return { seed: new Uint8Array(plain), account: stored.account };
}

export function forgetVault(): void {
  localStorage.removeItem(STORAGE_KEY);
}

async function deriveAesKey(password: string, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITERATIONS },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function fromHex(hex: string): Uint8Array<ArrayBuffer> {
  const clean = hex.trim().toLowerCase();
  if (!/^([0-9a-f]{2})*$/.test(clean)) throw new Error('not a hex string');
  return Uint8Array.from(clean.match(/../g) ?? [], (h) => parseInt(h, 16));
}
