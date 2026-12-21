// The wallet must sign exactly the bytes the contract verifies. These tests check the
// wallet's message construction against the contract's own test vectors, produced by
// client/scripts/gen-account-vectors.mjs and verified on-chain by the Rust tests.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
import { describe, expect, it } from 'vitest';
import { AUTH_CONTEXT, ROTATE_CONTEXT } from '../config';
import { authMessage, rotationMessage } from '../messages';
import { keyFromSeed } from '../vault';

const dir = join(import.meta.dirname, '../../../../contracts/qustody-account/test-vectors');
const vector = (name: string) => new Uint8Array(readFileSync(join(dir, name)));
const [ADDR_A, ADDR_B] = readFileSync(join(dir, 'addresses.txt'), 'utf8').trim().split('\n');
const PAYLOAD = vector('payload.bin');

describe('authorization message', () => {
  it('matches what the contract verifies for the account at A', () => {
    const ok = ml_dsa65.verify(vector('mldsa65.a.sig.bin'), authMessage(PAYLOAD, ADDR_A), vector('mldsa65.a.pk.bin'), {
      context: AUTH_CONTEXT,
    });
    expect(ok).toBe(true);
  });

  it('does not carry over to another account holding the same key', () => {
    const ok = ml_dsa65.verify(vector('mldsa65.a.sig.bin'), authMessage(PAYLOAD, ADDR_B), vector('mldsa65.a.pk.bin'), {
      context: AUTH_CONTEXT,
    });
    expect(ok).toBe(false);
  });

  it('is bound to the qustody/auth/v2 context', () => {
    expect(new TextDecoder().decode(AUTH_CONTEXT)).toBe('qustody/auth/v2');
  });
});

describe('rotation proof message', () => {
  it('matches the proof the contract accepts from key B for the account at A', () => {
    const ok = ml_dsa65.verify(vector('mldsa65.b.rotate-proof.bin'), rotationMessage(ADDR_A), vector('mldsa65.b.pk.bin'), {
      context: ROTATE_CONTEXT,
    });
    expect(ok).toBe(true);
  });
});

describe('key derivation', () => {
  it('rebuilds the same public key from the seed the vectors use', () => {
    const seedA = Uint8Array.from({ length: 32 }, (_, i) => i + 1);
    expect(keyFromSeed(seedA).publicKey).toEqual(vector('mldsa65.a.pk.bin'));
  });

  it('refuses a seed of the wrong length', () => {
    expect(() => keyFromSeed(new Uint8Array(31))).toThrow();
  });
});
