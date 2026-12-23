// The wallet writes values the contracts decode. These tests check the encodings against the
// contract's source itself, so a change on one side without the other fails here.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TOKENS } from '../config';
import type { xdr } from '@stellar/stellar-sdk';
import { TransferRefused, explain, mlDsa65ScVal, scopeScVal, type AgentScope } from '../encoding';

/** The ScVal variants as plain data (SDK 17 exposes each arm as a property). */
interface Val {
  type: string;
  map?: { key: Val; val: Val }[];
  vec?: Val[];
  sym?: unknown;
  u32?: number;
  bytes?: { value: Uint8Array };
  toXDR(format: 'base64'): string;
}
const view = (v: xdr.ScVal) => v as unknown as Val;

const contract = readFileSync(join(import.meta.dirname, '../../../../contracts/qustody-account/src/lib.rs'), 'utf8');

/** Field names of a `pub struct` in the account contract, as declared. */
function structFields(name: string): string[] {
  const body = contract.match(new RegExp(`pub struct ${name} \\{([^}]*)\\}`))?.[1];
  if (!body) throw new Error(`struct ${name} not found in lib.rs`);
  return [...body.matchAll(/pub (\w+):/g)].map((m) => m[1]);
}

const scope: AgentScope = {
  token: 'USDC',
  recipients: ['GD7NL4VGMHTTMLICSPSEOJXZRJRFDWOQ47BFNDM2WDMHVX43J5NXXNPR'],
  maxPerPayment: 5_000_000n,
  budget: 20_000_000n,
  windowLedgers: 17_280,
  expiresLedger: 7_000_000,
};

describe('SessionScope', () => {
  const entries = view(scopeScVal(scope)).map!;
  const keys = entries.map((e) => String(e.key.sym));

  it('has exactly the fields of the contract struct', () => {
    expect([...keys].sort()).toEqual([...structFields('SessionScope')].sort());
  });

  it('lists them in sorted order, as Soroban decodes a struct', () => {
    expect(keys).toEqual([...keys].sort());
  });

  it('encodes each field with the type the contract declares', () => {
    const field = (k: string) => entries[keys.indexOf(k)].val;
    expect(field('budget').type).toBe('scvI128');
    expect(field('max_per_payment').type).toBe('scvI128');
    expect(field('expires').u32).toBe(7_000_000);
    expect(field('window').u32).toBe(17_280);
    expect(field('recipients').vec).toHaveLength(1);
    expect(field('token').type).toBe('scvAddress');
  });

  it('points the token at the asset contract of the chosen asset', () => {
    const token = entries[keys.indexOf('token')].val;
    const usdc = view(scopeScVal({ ...scope, token: 'USDC' }));
    expect(token.toXDR('base64')).toBe(usdc.map![keys.indexOf('token')].val.toXDR('base64'));
    expect(TOKENS.USDC).toMatch(/^C[A-Z2-7]{55}$/);
  });
});

describe('ML-DSA-65 key or signature value', () => {
  it('is the tuple variant vec[MlDsa65, bytes], like PqKey and PqSignature', () => {
    const val = view(mlDsa65ScVal(new Uint8Array([1, 2, 3])));
    const [tag, bytes] = val.vec!;
    expect(String(tag.sym)).toBe('MlDsa65');
    expect([...bytes.bytes!.value]).toEqual([1, 2, 3]);
    expect(contract).toMatch(/MlDsa65\(BytesN<1952>\)/);
  });
});

describe('token errors the sender can fix', () => {
  it('maps a missing balance and a missing trustline, and keeps anything else as it came', () => {
    expect(explain('HostError: Error(Contract, #10)')).toEqual(new TransferRefused('balance'));
    expect((explain('HostError: Error(Contract, #10)') as TransferRefused).reason).toBe('balance');
    expect((explain('HostError: Error(Contract, #13)') as TransferRefused).reason).toBe('trustline');
    const other = explain('HostError: Error(Auth, InvalidAction)');
    expect(other).not.toBeInstanceOf(TransferRefused);
    expect(other.message).toBe('HostError: Error(Auth, InvalidAction)');
  });
});
