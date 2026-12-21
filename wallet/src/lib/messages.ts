// The exact bytes the account contract verifies. Kept apart from the network code so the
// tests can check them against the contract's own vectors.
import { Address } from '@stellar/stellar-sdk';

/** The account address the way the contract serializes it: ScVal XDR. */
export function addressXdr(account: string): Uint8Array {
  return new Address(account).toScVal().toXDR();
}

/** What __check_auth verifies: the Soroban payload followed by the account address. */
export function authMessage(payload: Uint8Array, account: string): Uint8Array {
  return concat(payload, addressXdr(account));
}

/** What rotate_key verifies with the new key: the account address alone. */
export function rotationMessage(account: string): Uint8Array {
  return addressXdr(account);
}

function concat(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length);
  out.set(a);
  out.set(b, a.length);
  return out;
}
