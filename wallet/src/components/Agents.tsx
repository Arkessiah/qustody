import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { StrKey } from '@stellar/stellar-sdk';
import { formatAmount, toStroops } from '../lib/amount';
import { agentSession, type AgentScope, type AgentSessionInfo } from '../lib/chain';
import type { TokenCode } from '../lib/config';
import type { Copy } from '../lib/i18n';
import { listAgents, rememberAgent } from '../lib/agents';
import { keyFromSeed, newSeed, toHex } from '../lib/vault';
import { short } from './Visuals';

const LEDGER_SECONDS = 5;
const WINDOWS = { hour: 720, day: 17_280, week: 120_960 } as const;
const EXPIRIES = { day: 17_280, week: 120_960, month: 518_400 } as const;

interface Props {
  t: Copy;
  account: string;
  ledger: number | null;
  busy: boolean;
  /** Runs add_session through the step-by-step view; resolves to the new id, or null if it did not settle. */
  onCreate(sessionPublicKey: Uint8Array, scope: AgentScope): Promise<number | null>;
  onRevoke(id: number): Promise<boolean>;
}

type Mode = { kind: 'list' } | { kind: 'form' } | { kind: 'review'; scope: AgentScope; label: string } | { kind: 'issued'; id: number; seed: Uint8Array };

function hours(ledgers: number): string {
  const h = (ledgers * LEDGER_SECONDS) / 3600;
  return h >= 48 ? `${Math.round(h / 24)} d` : `${Math.round(h)} h`;
}

export function Agents({ t, account, ledger, busy, onCreate, onRevoke }: Props) {
  const a = t.agents;
  const [mode, setMode] = useState<Mode>({ kind: 'list' });
  const [infos, setInfos] = useState<Record<number, AgentSessionInfo | null>>({});
  const [label, setLabel] = useState('');
  const [token, setToken] = useState<TokenCode>('USDC');
  const [recipients, setRecipients] = useState('');
  const [max, setMax] = useState('0.5');
  const [budget, setBudget] = useState('2');
  const [windowKey, setWindowKey] = useState<keyof typeof WINDOWS>('day');
  const [expiryKey, setExpiryKey] = useState<keyof typeof EXPIRIES>('week');
  const [approved, setApproved] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState<Uint8Array | null>(null);

  const records = listAgents(account);

  const refresh = useCallback(async () => {
    const entries = await Promise.all(listAgents(account).map(async (r) => [r.id, await agentSession(account, r.id).catch(() => null)] as const));
    setInfos(Object.fromEntries(entries));
  }, [account]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  function review(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const list = recipients
        .split(/\s+/)
        .map((r) => r.trim())
        .filter(Boolean);
      if (!list.every((r) => StrKey.isValidEd25519PublicKey(r) || StrKey.isValidContract(r))) throw new Error();
      const scope: AgentScope = {
        token,
        recipients: list,
        maxPerPayment: toStroops(max),
        budget: toStroops(budget),
        windowLedgers: WINDOWS[windowKey],
        expiresLedger: (ledger ?? 0) + EXPIRIES[expiryKey],
      };
      if (scope.maxPerPayment <= 0n || scope.budget < scope.maxPerPayment || !ledger) throw new Error();
      setApproved(false);
      setPending(newSeed());
      setMode({ kind: 'review', scope, label: label.trim() || a.tab });
    } catch {
      setError(a.invalid);
    }
  }

  async function sign() {
    if (mode.kind !== 'review' || !pending) return;
    const id = await onCreate(keyFromSeed(pending).publicKey, mode.scope);
    if (id === null) return;
    rememberAgent(account, { id, label: mode.label, createdAt: new Date().toISOString() });
    setMode({ kind: 'issued', id, seed: pending });
    setPending(null);
    refresh();
  }

  async function revoke(id: number) {
    if (await onRevoke(id)) refresh();
  }

  if (mode.kind === 'issued') {
    const seedHex = toHex(mode.seed);
    const config = JSON.stringify(
      {
        mcpServers: {
          qustody: {
            command: 'node',
            args: ['<path-to-qustody>/agent/src/mcp.mjs'],
            env: { QUSTODY_ACCOUNT: account, QUSTODY_SESSION_ID: String(mode.id), QUSTODY_SESSION_SEED_FILE: '~/.config/qustody/agent-session.seed' },
          },
        },
      },
      null,
      2,
    );
    const download = () => {
      const url = URL.createObjectURL(new Blob([`${seedHex}\n`], { type: 'text/plain' }));
      const link = Object.assign(document.createElement('a'), { href: url, download: 'agent-session.seed' });
      link.click();
      URL.revokeObjectURL(url);
    };
    return (
      <div className="panel">
        <h2 className="panel-title">{a.issuedTitle}</h2>
        <p className="note">{a.issuedLead}</p>
        <p className="kicker">{a.agentKey}</p>
        <p className="seed">{seedHex.match(/.{1,8}/g)?.join(' ')}</p>
        <div className="actions">
          <button type="button" className="btn" onClick={download}>
            {a.download}
          </button>
        </div>
        <p className="kicker">{a.config}</p>
        <pre className="seed code">{config}</pre>
        <div className="actions">
          <button type="button" className="btn primary" onClick={() => setMode({ kind: 'list' })}>
            {a.done}
          </button>
        </div>
      </div>
    );
  }

  if (mode.kind === 'review') {
    const s = mode.scope;
    const until = ledger ? new Date(Date.now() + (s.expiresLedger - ledger) * LEDGER_SECONDS * 1000).toLocaleString() : '';
    const windowText = a.windowsEvery[windowKey];
    const to = s.recipients.length ? `${a.onlyTo} ${s.recipients.map((r) => short(r, 4)).join(', ')}` : a.anyone;
    return (
      <div className="panel">
        <h2 className="panel-title">{a.reviewTitle}</h2>
        <p className="review-summary">
          {a.summary({ label: mode.label, max: formatAmount(s.maxPerPayment), budget: formatAmount(s.budget), asset: s.token, window: windowText, to, until })}
        </p>
        {!s.recipients.length && <p className="error">{a.anyWarning}</p>}
        <p className="note">{a.cannot}</p>
        <label className="check">
          <input type="checkbox" checked={approved} onChange={(e) => setApproved(e.target.checked)} />
          {a.approve}
        </label>
        <div className="actions">
          <button type="button" className="btn primary" disabled={!approved || busy} onClick={sign}>
            {a.sign}
          </button>
          <button type="button" className="btn quiet" disabled={busy} onClick={() => setMode({ kind: 'form' })}>
            {a.back}
          </button>
        </div>
      </div>
    );
  }

  if (mode.kind === 'form') {
    return (
      <form className="panel" onSubmit={review}>
        <h2 className="panel-title">{a.create}</h2>
        <div className="field">
          <label htmlFor="agent-label">{a.label}</label>
          <input id="agent-label" placeholder={a.labelHint} value={label} onChange={(e) => setLabel(e.target.value)} />
        </div>
        <fieldset className="assets">
          <legend>{a.asset}</legend>
          {(['USDC', 'XLM'] as const).map((code) => (
            <label key={code}>
              <input type="radio" name="agent-asset" value={code} checked={token === code} onChange={() => setToken(code)} />
              {code}
            </label>
          ))}
        </fieldset>
        <div className="field">
          <label htmlFor="agent-recipients">{a.recipients}</label>
          <textarea id="agent-recipients" rows={2} spellCheck={false} value={recipients} onChange={(e) => setRecipients(e.target.value)} />
          <span className="note">{a.recipientsHint}</span>
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor="agent-max">{a.maxPerPayment}</label>
            <input id="agent-max" inputMode="decimal" value={max} onChange={(e) => setMax(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="agent-budget">{a.budget}</label>
            <input id="agent-budget" inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} />
          </div>
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor="agent-window">{a.window}</label>
            <select id="agent-window" value={windowKey} onChange={(e) => setWindowKey(e.target.value as keyof typeof WINDOWS)}>
              {(Object.keys(WINDOWS) as (keyof typeof WINDOWS)[]).map((k) => (
                <option key={k} value={k}>
                  {a.windows[k]}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="agent-expiry">{a.expiry}</label>
            <select id="agent-expiry" value={expiryKey} onChange={(e) => setExpiryKey(e.target.value as keyof typeof EXPIRIES)}>
              {(Object.keys(EXPIRIES) as (keyof typeof EXPIRIES)[]).map((k) => (
                <option key={k} value={k}>
                  {a.expiries[k]}
                </option>
              ))}
            </select>
          </div>
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="actions">
          <button type="submit" className="btn primary">
            {a.review}
          </button>
          <button type="button" className="btn quiet" onClick={() => setMode({ kind: 'list' })}>
            {a.back}
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="panel">
      <h2 className="panel-title">{a.title}</h2>
      <p className="note">{a.lead}</p>
      {records.length === 0 ? (
        <p className="note">{a.none}</p>
      ) : (
        <ul className="agents">
          {records.map((r) => {
            const info = infos[r.id];
            return (
              <li key={r.id}>
                <div>
                  <strong>{r.label}</strong> <span className="note">#{r.id}</span>
                  <br />
                  {info ? (
                    <span className="note">
                      {formatAmount(info.available)} / {formatAmount(info.budget)} {info.token} {a.available} ·{' '}
                      {ledger && info.expiresLedger > ledger ? `${a.expiresIn} ${hours(info.expiresLedger - ledger)}` : a.expired}
                    </span>
                  ) : (
                    <span className="note">{a.revoked}</span>
                  )}
                </div>
                {info && (
                  <button type="button" className="btn small danger" disabled={busy} onClick={() => revoke(r.id)}>
                    {a.revoke}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <div className="actions">
        <button type="button" className="btn primary" disabled={busy} onClick={() => setMode({ kind: 'form' })}>
          {a.create}
        </button>
      </div>
    </div>
  );
}
