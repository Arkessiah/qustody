// Pure encodings shared with the contract: how the wallet writes the values the account and
// the token contracts read, and how it reads their errors. No network here, so the tests can
// check each one (src/lib/__tests__/encoding.test.ts).
import { Address, nativeToScVal, xdr } from '@stellar/stellar-sdk';
import { TOKENS, type TokenCode } from './config';

/** `PqKey` / `PqSignature` are tuple enums; Soroban encodes them as vec[symbol, bytes]. */
export function mlDsa65ScVal(bytes: Uint8Array): xdr.ScVal {
  return xdr.ScVal.scvVec([xdr.ScVal.scvSymbol('MlDsa65'), nativeToScVal(bytes)]);
}

export interface AgentScope {
  token: TokenCode;
  recipients: string[];
  maxPerPayment: bigint;
  budget: bigint;
  windowLedgers: number;
  expiresLedger: number;
}

/** SessionScope is a struct: a map with its field names in sorted order. */
export function scopeScVal(scope: AgentScope): xdr.ScVal {
  const entry = (k: string, v: xdr.ScVal) => new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(k), val: v });
  return xdr.ScVal.scvMap([
    entry('budget', nativeToScVal(scope.budget, { type: 'i128' })),
    entry('expires', xdr.ScVal.scvU32(scope.expiresLedger)),
    entry('max_per_payment', nativeToScVal(scope.maxPerPayment, { type: 'i128' })),
    entry('recipients', xdr.ScVal.scvVec(scope.recipients.map((r) => new Address(r).toScVal()))),
    entry('token', new Address(TOKENS[scope.token]).toScVal()),
    entry('window', xdr.ScVal.scvU32(scope.windowLedgers)),
  ]);
}

/** A transfer the token contract refused for a reason the sender can fix. */
export class TransferRefused extends Error {
  constructor(readonly reason: 'balance' | 'trustline') {
    super(reason);
  }
}

// Stellar Asset Contract errors: 10 = BalanceError, 13 = TrustlineMissingError.
export function explain(error: string): Error {
  const code = error.match(/Error\(Contract, #(\d+)\)/)?.[1];
  if (code === '10') return new TransferRefused('balance');
  if (code === '13') return new TransferRefused('trustline');
  return new Error(error);
}
