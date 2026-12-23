import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Agents } from './components/Agents';
import { Backup, CreateWallet, Unlock } from './components/Onboarding';
import { Process, type ProcessData } from './components/Process';
import { Journey } from './components/Journey';
import { HealBanner } from './components/HealBanner';
import { Logo } from './components/Logo';
import { Rosette, type RosetteActivity } from './components/Rosette';
import { Tips } from './components/Tips';
import { tip } from './components/tip';
import { Tour, type TourStep } from './components/Tour';
import {
  accountAddress,
  accountExists,
  accountKey,
  addSession,
  revokeSession,
  rotateKey,
  type AgentScope,
  type Settled,
  type TransferStages,
  deployAccount,
  fundWithFriendbot,
  latestLedger,
  tokenBalance,
  transferToken,
  TransferRefused,
} from './lib/chain';
import type { TokenCode } from './lib/config';
import { formatAmount, toStroops } from './lib/amount';
import { COPY, type Lang } from './lib/i18n';
import { forgetVault, hasVault, keyFromSeed, newSeed, openVault, saveVault, toHex, type MlDsaKey } from './lib/vault';

type Screen = 'create' | 'backup' | 'unlock' | 'wallet';

interface Wallet {
  key: MlDsaKey;
  account: string;
  exists: boolean;
  balances: Record<TokenCode, bigint> | null;
  deployTx?: string;
}

/** Not a key: a fixed byte pattern for the rosette shown before the user has one. */
const SAMPLE_PATTERN = Uint8Array.from({ length: 72 }, (_, i) => (i * 97 + 41) % 256);
const MICROPRINT = 'QUSTODY · ML-DSA-65 · FIPS 204 · CAP-87 · '.repeat(12);

function initialLang(): Lang {
  // The website links here with ?lang= so the wallet opens in the language the visitor was reading.
  const asked = new URLSearchParams(location.search).get('lang');
  if (asked === 'en' || asked === 'es') return asked;
  const saved = localStorage.getItem('qustody.lang');
  if (saved === 'en' || saved === 'es') return saved;
  return navigator.language.toLowerCase().startsWith('es') ? 'es' : 'en';
}

export function App() {
  const [lang, setLang] = useState<Lang>(initialLang);
  const t = COPY[lang];
  const [screen, setScreen] = useState<Screen>(hasVault() ? 'unlock' : 'create');
  const [pendingSeed, setPendingSeed] = useState<Uint8Array | null>(null);
  /** Set after a rotation: the backup screen then shows the address next to the new seed. */
  const [rotatedAccount, setRotatedAccount] = useState<string | null>(null);
  const [rotatePw, setRotatePw] = useState('');
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [ledger, setLedger] = useState<number | null>(null);
  const [busy, setBusy] = useState<'' | 'fund' | 'activate' | 'send' | 'rotate' | 'agent'>('');
  const [toast, setToast] = useState('');
  const [panel, setPanel] = useState<'' | 'send' | 'receive' | 'rotate' | 'agents'>('');
  const [asset, setAsset] = useState<TokenCode>('XLM');
  const [to, setTo] = useState('');
  const [amount, setAmount] = useState('5');
  const [attacker, setAttacker] = useState(false);
  const [copiedNow, setCopiedNow] = useState(false);

  const [process, setProcess] = useState<ProcessData | null>(null);
  const [reached, setReached] = useState(0);
  const [viewing, setViewing] = useState(0);
  const [waiting, setWaiting] = useState(false);
  const stepMode = useRef(true);
  const gate = useRef<(() => void) | null>(null);
  const processRef = useRef<HTMLDivElement>(null);
  const [touring, setTouring] = useState(false);
  const [tourSeen, setTourSeen] = useState(() => localStorage.getItem('qustody.tour.seen') === '1');
  /** Whether this account has settled at least one signed operation; kept per account. */
  const [moved, setMoved] = useState(false);

  const closeTour = useCallback(() => {
    setTouring(false);
    setTourSeen(true);
    localStorage.setItem('qustody.tour.seen', '1');
  }, []);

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

  function copyAddress() {
    if (!wallet) return;
    navigator.clipboard.writeText(wallet.account).then(() => {
      setCopiedNow(true);
      setTimeout(() => setCopiedNow(false), 2000);
    });
  }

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

  /** `knownAccount` is needed only after a rotation, when the address no longer follows from the key. */
  async function enter(seed: Uint8Array, knownAccount?: string) {
    const key = keyFromSeed(seed);
    const account = knownAccount ?? (await accountAddress(key.publicKey));
    const w: Wallet = { key, account, exists: false, balances: null };
    setWallet(w);
    setMoved(localStorage.getItem(`qustody.moved.${account}`) === '1');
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
    setProcess({ kind: 'transfer', publicKey: wallet.key.publicKey, account: wallet.account, deployTx: wallet.deployTx });
    setReached(1);
    setViewing(0);
    requestAnimationFrame(() => processRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  const stages = {
    onPayload: (payload: ProcessData['payload'] & object) => advance(2, { payload }),
    onSignature: (signature: ProcessData['signature'] & object) => advance(3, { signature }),
    onVerify: (verify: ProcessData['verify'] & object) => advance(4, { verify }),
    onSettled: async (settled: ProcessData['settled'] & object) => {
      setProcess((p) => (p ? { ...p, settled } : p));
      if (wallet) localStorage.setItem(`qustody.moved.${wallet.account}`, '1');
      setMoved(true);
      setReached(5);
      setViewing(5);
    },
  };

  async function rotate(e: FormEvent) {
    e.preventDefault();
    if (!wallet) return;
    try {
      await openVault(rotatePw);
    } catch {
      return setError(t.rotatePanel.wrong);
    }
    setBusy('rotate');
    stepMode.current = true;
    openProcess();
    setProcess((p) => (p ? { ...p, kind: 'rotate' } : p));
    const seed = newSeed();
    const next = keyFromSeed(seed);
    try {
      let settled = false;
      await rotateKey({
        key: wallet.key,
        account: wallet.account,
        newKey: next,
        stages: { ...stages, onSettled: async (s) => { settled = true; await stages.onSettled(s); } },
      });
      if (!settled) return;
      // Trust the chain, not the receipt: read the key back before replacing the local one.
      const onChain = await accountKey(wallet.account);
      if (toHex(onChain) !== toHex(next.publicKey)) throw new Error('the account does not hold the new key');
      await saveVault(seed, rotatePw, wallet.account);
      setWallet({ ...wallet, key: next });
      setRotatePw('');
      setPanel('');
      flash(t.rotatePanel.verified);
      setPendingSeed(seed);
      setRotatedAccount(wallet.account);
      setScreen('backup');
    } catch (err) {
      fail(err);
    } finally {
      setWaiting(false);
      setBusy('');
    }
  }

  /**
   * Run one of the account's own calls (add or revoke a session) through the step-by-step
   * view. Resolves to what the call returned once settled, or null if it did not settle.
   */
  async function runAccountCall(kind: 'session' | 'revoke', run: (st: TransferStages) => Promise<void>): Promise<{ value: unknown } | null> {
    if (!wallet) return null;
    setBusy('agent');
    stepMode.current = true;
    openProcess();
    setProcess((p) => (p ? { ...p, kind } : p));
    let result: { value: unknown } | null = null;
    try {
      await run({ ...stages, onSettled: async (s: Settled) => { result = { value: s.value }; await stages.onSettled(s); } });
      return result;
    } catch (err) {
      fail(err);
      return null;
    } finally {
      setWaiting(false);
      setBusy('');
    }
  }

  async function createAgent(sessionPublicKey: Uint8Array, scope: AgentScope): Promise<number | null> {
    if (!wallet) return null;
    const r = await runAccountCall('session', (st) => addSession({ key: wallet.key, account: wallet.account, sessionPublicKey, scope, stages: st }));
    return r && typeof r.value === 'number' ? r.value : null;
  }

  async function revokeAgent(id: number): Promise<boolean> {
    if (!wallet) return false;
    return (await runAccountCall('revoke', (st) => revokeSession({ key: wallet.key, account: wallet.account, id, stages: st }))) !== null;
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
        stages,
      });
      await refresh(wallet);
    } catch (err) {
      fail(err);
    } finally {
      setWaiting(false);
      setBusy('');
    }
  }

  const running = busy === 'send' || busy === 'rotate' || busy === 'agent';
  const activity: RosetteActivity =
    process?.verify?.accepted === false ? 'failed' : process?.settled ? 'verified' : running ? 'signing' : 'idle';
  const stageNow = process && running && !process.settled ? ` · ${Math.min(reached + 1, 6)}/6 ${t.stages[Math.min(reached, 5)].short}` : '';
  const journey = (
    <Journey
      t={t}
      done={{
        key: screen === 'wallet' && !!wallet,
        fund: !!wallet?.balances && wallet.balances.XLM > 0n,
        activate: !!wallet?.exists,
        move: moved,
      }}
      running={busy ? `${t.journey.running[busy]}${stageNow}…` : null}
    />
  );

  const tourSteps: TourStep[] = (
    [
      ['create', 'create'],
      ['journey', 'journey'],
      ['balance', 'balance'],
      ['primary', 'primary'],
      ['receive', 'receive'],
      ['agents', 'agents'],
      ['rotate', 'rotate'],
      ['fund', 'fund'],
      ['watch', 'watch'],
      ['specimen', 'specimen'],
      ['rosette', 'rosette'],
      ['langs', 'langs'],
      ['help', 'help'],
    ] as const
  ).map(([target, copy]) => ({ target, ...t.tour.steps[copy] }));

  const header = (
    <>
      <header className="topbar">
        <Logo className="brand" />
        <div className="status">
          <button
            type="button"
            className={tourSeen ? 'tour-open' : 'tour-open fresh'}
            data-tour="help"
            onClick={() => setTouring(true)}
            {...tip(t.tips.tour)}
          >
            <span aria-hidden="true">?</span>
            <span className="tour-label">{t.tour.open}</span>
          </button>
          <div className="lang" role="group" aria-label="Language" data-tour="langs">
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
      <HealBanner t={t.heal} />
      {journey}
    </>
  );

  const overlays = (
    <>
      <Tips />
      {touring && <Tour steps={tourSteps} labels={t.tour} onClose={closeTour} />}
    </>
  );

  if (screen !== 'wallet' || !wallet) {
    return (
      <>
        {header}
        <main className="hero">
          <section className="hero-text" data-tour="create">
            {screen === 'create' && (
              <CreateWallet
                t={t}
                onReady={(seed, isNew, account) => {
                  if (isNew) {
                    setPendingSeed(seed);
                    setScreen('backup');
                  } else enter(seed, account).catch(fail);
                }}
              />
            )}
            {screen === 'backup' && pendingSeed && (
              <Backup
                t={t}
                seed={pendingSeed}
                account={rotatedAccount ?? undefined}
                onDone={() => {
                  if (rotatedAccount) setScreen('wallet');
                  else enter(pendingSeed).catch(fail);
                  setPendingSeed(null);
                  setRotatedAccount(null);
                }}
              />
            )}
            {screen === 'unlock' && (
              <Unlock
                t={t}
                onUnlock={async (pw) => {
                  try {
                    const vault = await openVault(pw);
                    await enter(vault.seed, vault.account);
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
          <section className="rosette-panel" data-tour="specimen">
            {rotatedAccount && wallet ? (
              // After a rotation the new key draws its own rosette, right next to its seed.
              <>
                <Rosette key={toHex(wallet.key.publicKey.slice(0, 8))} publicKey={wallet.key.publicKey} label={t.rosetteCaption} />
                <p className="rosette-caption">{t.rosetteCaption}</p>
              </>
            ) : (
              <>
                <Rosette publicKey={SAMPLE_PATTERN} label={t.process.sample} />
                <p className="rosette-caption">{t.process.sample}</p>
              </>
            )}
          </section>
        </main>
        {toast && <p className="toast" role="status">{toast}</p>}
        {overlays}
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
            <div className="balance" data-tour="balance">
              <strong>{wallet.balances === null ? '—' : `${formatAmount(wallet.balances.XLM)} XLM`}</strong>
              <span className="balance-second">{wallet.balances === null ? '' : `${formatAmount(wallet.balances.USDC)} USDC`}</span>
              <div className="address-card">
                <span className="address-label">{t.account}</span>
                <code className="address-full">{wallet.account}</code>
                <button type="button" className="btn small" onClick={copyAddress} {...tip(t.tips.copy)}>
                  {copiedNow ? `✓ ${t.copied}` : t.copy}
                </button>
              </div>
            </div>
            {!wallet.exists && <p className="note">{t.notDeployed}</p>}
            {!wallet.exists && (
              <div className="actions">
                <button type="button" className="btn primary" disabled={!!busy} onClick={activate} data-tour="primary" {...tip(t.tips.activate)}>
                  {busy === 'activate' ? t.activating : t.activate}
                </button>
              </div>
            )}
            <div className="actions money">
              {/* Send and Receive always sit first; Send waits, explained, until the account exists. */}
              <span className="tip-host" data-tip={wallet.exists ? t.tips.send : t.tips.sendLocked}>
                <button
                  type="button"
                  className={wallet.exists ? 'btn primary' : 'btn'}
                  disabled={!!busy || !wallet.exists}
                  aria-expanded={panel === 'send'}
                  onClick={() => setPanel(panel === 'send' ? '' : 'send')}
                  {...(wallet.exists ? { 'data-tour': 'primary' } : {})}
                  {...tip(wallet.exists ? t.tips.send : t.tips.sendLocked)}
                >
                  <span aria-hidden="true">↑</span> {t.send}
                </button>
              </span>
              <button
                type="button"
                className="btn"
                aria-expanded={panel === 'receive'}
                onClick={() => setPanel(panel === 'receive' ? '' : 'receive')}
                data-tour="receive"
                {...tip(t.tips.receive)}
              >
                <span aria-hidden="true">↓</span> {t.receive}
              </button>
            </div>
            <div className="actions">
              {wallet.exists && (
                <button
                  type="button"
                  className="btn"
                  disabled={!!busy}
                  aria-expanded={panel === 'agents'}
                  onClick={() => setPanel(panel === 'agents' ? '' : 'agents')}
                  data-tour="agents"
                  {...tip(t.tips.agents)}
                >
                  {t.agents.tab}
                </button>
              )}
              {wallet.exists && (
                <button
                  type="button"
                  className="btn"
                  disabled={!!busy}
                  aria-expanded={panel === 'rotate'}
                  onClick={() => setPanel(panel === 'rotate' ? '' : 'rotate')}
                  data-tour="rotate"
                  {...tip(t.tips.rotate)}
                >
                  {t.rotate}
                </button>
              )}
              <button type="button" className="btn" disabled={!!busy} onClick={fund} data-tour="fund" {...tip(t.tips.getXlm)}>
                {busy === 'fund' ? t.funding : t.getXlm}
              </button>
              <button type="button" className="btn quiet" onClick={openProcess} data-tour="watch" {...tip(t.tips.watch)}>
                {t.watch}
              </button>
            </div>
            {panel === 'receive' && (
              <div className="panel">
                <h2 className="panel-title">{t.receivePanel.title}</h2>
                <p className="seed">{wallet.account}</p>
                <div className="actions">
                  <button type="button" className="btn primary" onClick={copyAddress} {...tip(t.tips.copy)}>
                    {copiedNow ? `✓ ${t.copied}` : t.copy}
                  </button>
                </div>
                <p className="note">{t.receivePanel.body}</p>
              </div>
            )}
            {panel === 'agents' && wallet.exists && (
              <Agents t={t} account={wallet.account} ledger={ledger} busy={!!busy} onCreate={createAgent} onRevoke={revokeAgent} />
            )}
            {panel === 'rotate' && wallet.exists && (
              <form className="panel" onSubmit={rotate}>
                <h2 className="panel-title">{t.rotatePanel.title}</h2>
                <p className="note">{t.rotatePanel.body}</p>
                <div className="field">
                  <label htmlFor="rotate-pw">{t.rotatePanel.password}</label>
                  <input id="rotate-pw" type="password" autoComplete="current-password" value={rotatePw} onChange={(e) => setRotatePw(e.target.value)} />
                </div>
                <div className="actions">
                  <button type="submit" className="btn primary" disabled={!!busy || !rotatePw}>
                    {busy === 'rotate' ? t.rotatePanel.running : t.rotatePanel.go}
                  </button>
                </div>
              </form>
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
                <label className="check" {...tip(t.tips.attacker)}>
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
          <section className="rosette-panel" data-tour="rosette">
            <Rosette publicKey={wallet.key.publicKey} label={t.rosetteCaption} activity={activity} />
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
              running={running}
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
      {overlays}
    </>
  );
}
