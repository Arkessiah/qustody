import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Backup, CreateWallet, Unlock } from './components/Onboarding';
import { Process, type ProcessData } from './components/Process';
import { Rosette } from './components/Rosette';
import { short } from './components/Visuals';
import {
  accountAddress,
  accountExists,
  deployAccount,
  fundWithFriendbot,
  latestLedger,
  tokenBalance,
  transferToken,
  TransferRefused,
} from './lib/chain';
import type { TokenCode } from './lib/config';
import { COPY, type Lang } from './lib/i18n';
import { forgetVault, hasVault, keyFromSeed, openVault, toHex, type MlDsaKey } from './lib/vault';

type Screen = 'create' | 'backup' | 'unlock' | 'wallet';

interface Wallet {
  key: MlDsaKey;
  account: string;
  exists: boolean;
  balances: Record<TokenCode, bigint> | null;
  deployTx?: string;
}

const STROOPS = 10_000_000n;
/** Not a key: a fixed byte pattern for the rosette shown before the user has one. */
const SAMPLE_PATTERN = Uint8Array.from({ length: 72 }, (_, i) => (i * 97 + 41) % 256);
const MICROPRINT = 'QUSTODY · ML-DSA-65 · FIPS 204 · CAP-87 · '.repeat(12);

function initialLang(): Lang {
  const saved = localStorage.getItem('qustody.lang');
  if (saved === 'en' || saved === 'es') return saved;
  return navigator.language.toLowerCase().startsWith('es') ? 'es' : 'en';
}

function toStroops(xlm: string): bigint {
  const m = xlm.trim().match(/^(\d+)(?:[.,](\d{1,7}))?$/);
  if (!m) throw new Error('amount');
  return BigInt(m[1]) * STROOPS + BigInt((m[2] ?? '').padEnd(7, '0'));
}

/** Two decimals for display; both assets have 7. */
function formatAmount(stroops: bigint): string {
  const whole = stroops / STROOPS;
  const frac = (stroops % STROOPS).toString().padStart(7, '0').slice(0, 2);
  return `${whole.toLocaleString('en-US')}.${frac}`;
}

export function App() {
  const [lang, setLang] = useState<Lang>(initialLang);
  const t = COPY[lang];
  const [screen, setScreen] = useState<Screen>(hasVault() ? 'unlock' : 'create');
  const [pendingSeed, setPendingSeed] = useState<Uint8Array | null>(null);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [ledger, setLedger] = useState<number | null>(null);
  const [busy, setBusy] = useState<'' | 'fund' | 'activate' | 'send'>('');
  const [toast, setToast] = useState('');
  const [panel, setPanel] = useState<'' | 'send' | 'receive'>('');
  const [asset, setAsset] = useState<TokenCode>('XLM');
  const [to, setTo] = useState('');
  const [amount, setAmount] = useState('5');
  const [attacker, setAttacker] = useState(false);

  const [process, setProcess] = useState<ProcessData | null>(null);
  const [reached, setReached] = useState(0);
  const [viewing, setViewing] = useState(0);
  const [waiting, setWaiting] = useState(false);
  const stepMode = useRef(true);
  const gate = useRef<(() => void) | null>(null);
  const processRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    localStorage.setItem('qustody.lang', lang);
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    let alive = true;
    const tick = () => latestLedger().then((l) => alive && setLedger(l)).catch(() => {});
    tick();
    const id = setInterval(tick, 5000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((current) => (current === msg ? '' : current)), 4000);
  };
  // Errors stay until dismissed: a vanishing message is useless when a transfer fails.
  const [error, setError] = useState('');
  const fail = (e: unknown) => {
    console.error(e);
    if (e instanceof TransferRefused) return setError(t.errors[e.reason]);
    // The RPC client rejects with plain {code, message} objects, not Errors.
    const message = e instanceof Error ? e.message : ((e as { message?: string })?.message ?? String(e));
    setError(`${t.errors.generic} ${message}`);
  };

  const refresh = useCallback(async (w: Wallet) => {
    const [exists, xlm, usdc] = await Promise.all([
      accountExists(w.account),
      tokenBalance('XLM', w.account).catch(() => 0n),
      tokenBalance('USDC', w.account).catch(() => 0n),
    ]);
    const balances = { XLM: xlm, USDC: usdc };
    setWallet((prev) => (prev && prev.account === w.account ? { ...prev, exists, balances } : prev));
  }, []);

  async function enter(seed: Uint8Array) {
    const key = keyFromSeed(seed);
    const account = await accountAddress(key.publicKey);
    const w: Wallet = { key, account, exists: false, balances: null };
    setWallet(w);
    setScreen('wallet');
    refresh(w).catch(fail);
  }

  async function fund() {
    if (!wallet) return;
    setBusy('fund');
    try {
      await fundWithFriendbot(wallet.account);
      await refresh(wallet);
    } catch (e) {
      fail(e);
    } finally {
      setBusy('');
    }
  }

  async function activate() {
    if (!wallet) return;
    setBusy('activate');
    try {
      const settled = await deployAccount(wallet.key.publicKey);
      setWallet({ ...wallet, deployTx: settled.hash });
      await refresh({ ...wallet, deployTx: settled.hash });
    } catch (e) {
      // Someone may have deployed this key's account first; that is the same account.
      if (await accountExists(wallet.account)) await refresh(wallet);
      else fail(e);
    } finally {
      setBusy('');
    }
  }

  /** Called by each stage of the flow; in step mode it holds until "Next step". */
  const advance = useCallback(async (i: number, patch: Partial<ProcessData>) => {
    setProcess((p) => (p ? { ...p, ...patch } : p));
    setReached(i);
    setViewing(i);
    if (!stepMode.current) return;
    setWaiting(true);
    await new Promise<void>((resolve) => (gate.current = resolve));
    setWaiting(false);
  }, []);

  function release(all: boolean) {
    if (all) stepMode.current = false;
    gate.current?.();
    gate.current = null;
  }

  function openProcess() {
    if (!wallet) return;
    setProcess({ publicKey: wallet.key.publicKey, account: wallet.account, deployTx: wallet.deployTx });
    setReached(1);
    setViewing(0);
    requestAnimationFrame(() => processRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!wallet) return;
    let stroops: bigint;
    try {
      stroops = toStroops(amount);
    } catch {
      return flash(t.sendForm.amount);
    }
    setBusy('send');
    stepMode.current = true;
    openProcess();
    try {
      await transferToken({
        token: asset,
        key: wallet.key,
        account: wallet.account,
        to: to.trim(),
        stroops,
        attacker,
        stages: {
          onPayload: (payload) => advance(2, { payload }),
          onSignature: (signature) => advance(3, { signature }),
          onVerify: (verify) => advance(4, { verify }),
          onSettled: async (settled) => {
            setProcess((p) => (p ? { ...p, settled } : p));
            setReached(5);
            setViewing(5);
          },
        },
      });
      await refresh(wallet);
    } catch (err) {
      fail(err);
    } finally {
      setWaiting(false);
      setBusy('');
    }
  }

  const header = (
    <>
      <header className="topbar">
        <div className="brand">
          Q<span>ustody</span>
        </div>
        <div className="status">
          <div className="lang" role="group" aria-label="Language">
            {(['en', 'es'] as const).map((l) => (
              <button key={l} type="button" aria-pressed={lang === l} onClick={() => setLang(l)}>
                {l.toUpperCase()}
              </button>
            ))}
          </div>
          <span className="net">{t.network}</span>
          {ledger !== null && (
            <span className="live">
              {t.ledger} {ledger.toLocaleString('en-US')}
            </span>
          )}
        </div>
      </header>
      <div className="microprint" aria-hidden="true">
        {MICROPRINT}
      </div>
    </>
  );

  if (screen !== 'wallet' || !wallet) {
    return (
      <>
        {header}
        <main className="hero">
          <section className="hero-text">
            {screen === 'create' && (
              <CreateWallet
                t={t}
                onReady={(seed, isNew) => {
                  if (isNew) {
                    setPendingSeed(seed);
                    setScreen('backup');
                  } else enter(seed).catch(fail);
                }}
              />
            )}
            {screen === 'backup' && pendingSeed && (
              <Backup
                t={t}
                seed={pendingSeed}
                onDone={() => {
                  enter(pendingSeed).catch(fail);
                  setPendingSeed(null);
                }}
              />
            )}
            {screen === 'unlock' && (
              <Unlock
                t={t}
                onUnlock={async (pw) => {
                  try {
                    await enter(await openVault(pw));
                    return true;
                  } catch {
                    return false;
                  }
                }}
                onForget={() => {
                  forgetVault();
                  setScreen('create');
                }}
              />
            )}
          </section>
          <section className="rosette-panel">
            <Rosette publicKey={SAMPLE_PATTERN} label={t.process.sample} />
            <p className="rosette-caption">{t.process.sample}</p>
          </section>
        </main>
        {toast && <p className="toast" role="status">{toast}</p>}
      </>
    );
  }

  const fingerprint = toHex(wallet.key.publicKey.slice(0, 8)).toUpperCase().match(/.{4}/g)!.join(' ');

  return (
    <>
      {header}
      <main>
        <div className="hero">
          <section className="hero-text">
            <p className="kicker">{t.kicker}</p>
            <h1>{t.headline}</h1>
            <div className="balance">
              <strong>{wallet.balances === null ? '—' : `${formatAmount(wallet.balances.XLM)} XLM`}</strong>
              <span className="balance-second">{wallet.balances === null ? '' : `${formatAmount(wallet.balances.USDC)} USDC`}</span>
              <span className="address">
                <code title={wallet.account}>{short(wallet.account)}</code>
                <button
                  type="button"
                  className="btn small"
                  onClick={() => navigator.clipboard.writeText(wallet.account).then(() => flash(t.copied))}
                >
                  {t.copy}
                </button>
              </span>
            </div>
            {!wallet.exists && <p className="note">{t.notDeployed}</p>}
            <div className="actions">
              {wallet.exists ? (
                <button type="button" className="btn primary" disabled={!!busy} aria-expanded={panel === 'send'} onClick={() => setPanel(panel === 'send' ? '' : 'send')}>
                  {t.send}
                </button>
              ) : (
                <button type="button" className="btn primary" disabled={!!busy} onClick={activate}>
                  {busy === 'activate' ? t.activating : t.activate}
                </button>
              )}
              <button type="button" className="btn" aria-expanded={panel === 'receive'} onClick={() => setPanel(panel === 'receive' ? '' : 'receive')}>
                {t.receive}
              </button>
              <button type="button" className="btn" disabled={!!busy} onClick={fund}>
                {busy === 'fund' ? t.funding : t.getXlm}
              </button>
              <button type="button" className="btn quiet" onClick={openProcess}>
                {t.watch}
              </button>
            </div>
            {panel === 'receive' && (
              <div className="panel">
                <h2 className="panel-title">{t.receivePanel.title}</h2>
                <p className="seed">{wallet.account}</p>
                <p className="note">{t.receivePanel.body}</p>
              </div>
            )}
            {panel === 'send' && wallet.exists && (
              <form className="panel" onSubmit={send}>
                <fieldset className="assets">
                  <legend>{t.sendForm.asset}</legend>
                  {(['XLM', 'USDC'] as const).map((code) => (
                    <label key={code}>
                      <input type="radio" name="asset" value={code} checked={asset === code} onChange={() => setAsset(code)} />
                      {code}
                      {wallet.balances && <small>{formatAmount(wallet.balances[code])}</small>}
                    </label>
                  ))}
                </fieldset>
                <div className="field">
                  <label htmlFor="to">{t.sendForm.to}</label>
                  <input id="to" required spellCheck={false} autoComplete="off" value={to} onChange={(e) => setTo(e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="amount">{t.sendForm.amount}</label>
                  <input id="amount" inputMode="decimal" required value={amount} onChange={(e) => setAmount(e.target.value)} />
                </div>
                <label className="check">
                  <input type="checkbox" checked={attacker} onChange={(e) => setAttacker(e.target.checked)} />
                  <span>
                    {t.sendForm.attacker}
                    <br />
                    <span className="note">{t.sendForm.attackerHint}</span>
                  </span>
                </label>
                <div className="actions">
                  <button type="submit" className={attacker ? 'btn danger' : 'btn primary'} disabled={!!busy}>
                    {t.sendForm.go}
                  </button>
                </div>
              </form>
            )}
          </section>
          <section className="rosette-panel">
            <Rosette publicKey={wallet.key.publicKey} label={t.rosetteCaption} />
            <p className="rosette-caption">
              {t.rosetteCaption}
              <br />
              <b>
                {t.rosetteFingerprint} {fingerprint}
              </b>
            </p>
          </section>
        </div>
        <div ref={processRef}>
          {process && (
            <Process
              t={t}
              data={process}
              reached={reached}
              viewing={viewing}
              onView={setViewing}
              waiting={waiting}
              running={busy === 'send'}
              onNext={() => release(false)}
              onRunAll={() => release(true)}
              onClose={() => setProcess(null)}
            />
          )}
        </div>
      </main>
      {toast && (
        <p className="toast" role="status">
          {toast}
        </p>
      )}
      {error && (
        <div className="toast error-toast" role="alert">
          <span>{error}</span>
          <button type="button" className="btn small" onClick={() => setError('')}>
            ✕<span className="visually-hidden">Dismiss</span>
          </button>
        </div>
      )}
    </>
  );
}
