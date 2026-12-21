import { beforeEach, describe, expect, it } from 'vitest';
import { forgetVault, fromHex, hasVault, newSeed, openVault, saveVault, toHex } from '../vault';

// Node has WebCrypto but no localStorage; a Map-backed stand-in is enough here.
beforeEach(() => {
  const store = new Map<string, string>();
  globalThis.localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
    key: (i: number) => [...store.keys()][i] ?? null,
    get length() {
      return store.size;
    },
  } as Storage;
});

describe('vault', () => {
  it('returns the seed with the right password', async () => {
    const seed = newSeed();
    await saveVault(seed, 'correct horse battery');
    expect(hasVault()).toBe(true);
    expect((await openVault('correct horse battery')).seed).toEqual(seed);
  });

  it('refuses a wrong password', async () => {
    await saveVault(newSeed(), 'correct horse battery');
    await expect(openVault('wrong password here')).rejects.toThrow();
  });

  it('never stores the seed in the clear', async () => {
    const seed = newSeed();
    await saveVault(seed, 'correct horse battery');
    expect(localStorage.getItem('qustody.vault.v1')).not.toContain(toHex(seed));
  });

  it('keeps the account address after a rotation', async () => {
    const account = 'CCQ2DINBUGQ2DINBUGQ2DINBUGQ2DINBUGQ2DINBUGQ2DINBUGQ2CNSG';
    await saveVault(newSeed(), 'correct horse battery', account);
    expect((await openVault('correct horse battery')).account).toBe(account);
  });

  it('forgets', async () => {
    await saveVault(newSeed(), 'correct horse battery');
    forgetVault();
    expect(hasVault()).toBe(false);
  });

  it('round-trips hex and rejects garbage', () => {
    expect(toHex(fromHex('00ff10'))).toBe('00ff10');
    expect(() => fromHex('zz')).toThrow();
  });
});
