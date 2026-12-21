import { useState, type FormEvent } from 'react';
import type { Copy } from '../lib/i18n';
import { fromHex, newSeed, saveVault, toHex } from '../lib/vault';

const MIN_PASSWORD = 10;

/** Create a new key (or restore one from its seed) and store it encrypted. */
export function CreateWallet({ t, onReady }: { t: Copy; onReady(seed: Uint8Array, isNew: boolean, account?: string): void }) {
  const [restoring, setRestoring] = useState(false);
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [seedHex, setSeedHex] = useState('');
  const [account, setAccount] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password.length < MIN_PASSWORD) return setError(t.create.tooShort);
    if (password !== repeat) return setError(t.create.mismatch);
    let seed: Uint8Array;
    try {
      seed = restoring ? fromHex(seedHex) : newSeed();
      if (seed.length !== 32) throw new Error();
    } catch {
      return setError(t.create.seedLabel);
    }
    setBusy(true);
    const knownAccount = restoring && account.trim() ? account.trim() : undefined;
    await saveVault(seed, password, knownAccount);
    onReady(seed, !restoring, knownAccount);
  }

  return (
    <form className="panel" onSubmit={submit} noValidate>
      <h1>{t.create.title}</h1>
      <p className="note">{t.create.lead}</p>
      {restoring && (
        <div className="field">
          <label htmlFor="seed">{t.create.seedLabel}</label>
          <textarea id="seed" rows={3} spellCheck={false} autoComplete="off" value={seedHex} onChange={(e) => setSeedHex(e.target.value)} />
        </div>
      )}
      {restoring && (
        <div className="field">
          <label htmlFor="account">{t.create.accountLabel}</label>
          <input id="account" spellCheck={false} autoComplete="off" value={account} onChange={(e) => setAccount(e.target.value)} />
        </div>
      )}
      <div className="field">
        <label htmlFor="pw">{t.create.password}</label>
        <input id="pw" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="pw2">{t.create.repeat}</label>
        <input id="pw2" type="password" autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} />
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button className="btn primary" type="submit" disabled={busy}>
          {restoring ? t.create.restoreGo : t.create.go}
        </button>
        <button className="btn quiet" type="button" onClick={() => setRestoring(!restoring)}>
          {restoring ? t.create.go : t.create.restore}
        </button>
      </div>
    </form>
  );
}

/** Shown once after creating a key: the seed is the only way back to the account. */
export function Backup({ t, seed, account, onDone }: { t: Copy; seed: Uint8Array; account?: string; onDone(): void }) {
  const [saved, setSaved] = useState(false);
  return (
    <div className="panel">
      <h1>{account ? t.create.rotatedTitle : t.create.backupTitle}</h1>
      <p className="note">{account ? t.create.rotatedLead : t.create.backupLead}</p>
      <p className="seed">{toHex(seed).match(/.{1,8}/g)?.join(' ')}</p>
      {account && (
        <>
          <p className="kicker">{t.create.backupAddress}</p>
          <p className="seed">{account}</p>
        </>
      )}
      <label className="check">
        <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
        {t.create.backupDone}
      </label>
      <div className="actions">
        <button className="btn primary" type="button" disabled={!saved} onClick={onDone}>
          {t.create.continue}
        </button>
      </div>
    </div>
  );
}

export function Unlock({ t, onUnlock, onForget }: { t: Copy; onUnlock(password: string): Promise<boolean>; onForget(): void }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const ok = await onUnlock(password);
    setBusy(false);
    if (!ok) setError(t.unlock.wrong);
  }

  return (
    <form className="panel" onSubmit={submit}>
      <h1>{t.unlock.title}</h1>
      <div className="field">
        <label htmlFor="pw">{t.unlock.password}</label>
        <input id="pw" type="password" autoComplete="current-password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button className="btn primary" type="submit" disabled={busy || !password}>
          {t.unlock.go}
        </button>
        <button
          className="btn quiet"
          type="button"
          onClick={() => {
            if (window.confirm(t.unlock.forgetConfirm)) onForget();
          }}
        >
          {t.unlock.forget}
        </button>
      </div>
    </form>
  );
}
