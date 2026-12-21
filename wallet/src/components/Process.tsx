import { EXPLORER, FACTORY_ID, SIZES, TX_INSTRUCTION_LIMIT } from '../lib/config';
import type { PayloadStage, Settled, SignatureStage, VerifyStage } from '../lib/chain';
import type { Copy } from '../lib/i18n';
import { toHex } from '../lib/vault';
import { Bytes, Meters, SizeBars, short } from './Visuals';
import { Lattice, PK_LAYOUT, SIG_LAYOUT } from './Lattice';
import { tip } from './tip';

export interface ProcessData {
  kind: 'transfer' | 'rotate' | 'session' | 'revoke';
  publicKey: Uint8Array;
  account: string;
  deployTx?: string;
  payload?: PayloadStage;
  signature?: SignatureStage;
  verify?: VerifyStage;
  settled?: Settled;
}

type StageState = 'pending' | 'now' | 'done' | 'failed';

interface Props {
  t: Copy;
  data: ProcessData;
  /** Index of the stage the flow has reached. */
  reached: number;
  /** Stage on screen; may be an earlier one the user went back to. */
  viewing: number;
  onView(i: number): void;
  waiting: boolean;
  running: boolean;
  onNext(): void;
  onRunAll(): void;
  onClose(): void;
}

const fmt = (n: number) => n.toLocaleString('en-US');
const xlm = (stroops: string) => (Number(stroops) / 1e7).toFixed(4);

export function Process(props: Props) {
  const { t, data, reached, viewing } = props;
  const failed = data.verify?.accepted === false;

  const state = (i: number): StageState => {
    if (failed) return i < 4 ? 'done' : i === 4 ? 'failed' : 'pending';
    if (data.settled || i < reached) return 'done';
    return i === reached ? 'now' : 'pending';
  };

  const tags = [
    `${fmt(SIZES.mlDsa65PublicKey)} B`,
    short(data.account, 3),
    data.payload ? '32 B' : '—',
    data.signature ? `${fmt(data.signature.signature.length)} B` : '—',
    data.verify ? (data.verify.accepted ? `${(data.verify.instructions! / 1e6).toFixed(1)}M` : '✕') : '—',
    data.settled ? `#${fmt(data.settled.ledger)}` : '—',
  ];

  const stage = t.stages[viewing];

  return (
    <section className="process" id="process" aria-labelledby="process-title">
      <div className="process-side">
        <div>
          <h2 id="process-title">{t.process.title}</h2>
          <p className="note">{t.process.lead}</p>
        </div>
        <ol className="stages">
          {t.stages.map((s, i) => (
            <li key={s.short} data-state={state(i)} aria-current={i === viewing ? 'step' : undefined}>
              <button type="button" disabled={i > reached} onClick={() => props.onView(i)} {...tip(t.tips.stage)}>
                {s.short}
              </button>
              <small>{tags[i]}</small>
            </li>
          ))}
        </ol>
        <div className="controls">
          {props.waiting && (
            <>
              <button type="button" className="btn primary" onClick={props.onNext} {...tip(t.tips.next)}>
                {t.process.next}
              </button>
              <button type="button" className="btn quiet" onClick={props.onRunAll} {...tip(t.tips.runAll)}>
                {t.process.runAll}
              </button>
            </>
          )}
          {!props.running && (
            <button type="button" className="btn" onClick={props.onClose}>
              {t.process.again}
            </button>
          )}
        </div>
      </div>

      <div className="stage" aria-live="polite">
        <p className="stage-tag">
          {String(viewing + 1).padStart(2, '0')} · {stage.short.toUpperCase()}
        </p>
        <h3>{failed && viewing === 4 ? t.process.rejected : stage.title}</h3>
        <p>{failed && viewing === 4 ? t.process.rejectedBody : bodyFor(t, data.kind, viewing)}</p>
        <StageVisual i={viewing} t={t} data={data} />
        <p className="why">{failed && viewing === 4 ? t.process.rejectedWhy : stage.why}</p>
      </div>
    </section>
  );
}

function bodyFor(t: Copy, kind: ProcessData['kind'], i: number): string {
  if (kind === 'rotate' && i === 2) return t.rotateStages.payload;
  if (kind === 'rotate' && i === 5) return t.rotateStages.settled;
  if (kind === 'session' && i === 2) return t.agentStages.addPayload;
  if (kind === 'session' && i === 5) return t.agentStages.addSettled;
  if (kind === 'revoke' && i === 2) return t.agentStages.revokePayload;
  if (kind === 'revoke' && i === 5) return t.agentStages.revokeSettled;
  return t.stages[i].body;
}

function StageVisual({ i, t, data }: { i: number; t: Copy; data: ProcessData }) {
  const m = t.meters;
  switch (i) {
    case 0:
      return (
        <>
          <SizeBars
            rows={[
              { label: t.bars.classicKey, bytes: SIZES.ed25519PublicKey },
              { label: t.bars.pqKey, bytes: SIZES.mlDsa65PublicKey, pq: true },
            ]}
          />
          <Lattice bytes={data.publicKey} layout={PK_LAYOUT} label={t.lattice.pk} />
          <Bytes hex={toHex(data.publicKey)} />
          <Meters
            items={[
              { label: m.size, value: `${fmt(SIZES.mlDsa65PublicKey)} B` },
              { label: m.vsClassic, value: `×${SIZES.mlDsa65PublicKey / SIZES.ed25519PublicKey}` },
              { label: 'FIPS 204', value: 'ML-DSA-65' },
              { label: m.next, value: t.stages[1].short },
            ]}
          />
        </>
      );
    case 1:
      return (
        <Meters
          items={[
            { label: t.account, value: data.account },
            { label: 'Factory', value: short(FACTORY_ID, 8) },
            ...(data.deployTx
              ? [{ label: m.txHash, value: <a href={`${EXPLORER}/tx/${data.deployTx}`} target="_blank" rel="noreferrer">{short(data.deployTx, 8)}</a> }]
              : []),
            { label: m.next, value: t.stages[2].short },
          ]}
        />
      );
    case 2: {
      const p = data.payload;
      if (!p) return <Waiting />;
      return (
        <>
          <dl className="preimage">
            <dt>{m.calls}</dt>
            <dd>
              {short(p.invocation.contract, 4)}.{p.invocation.fn}({p.invocation.args.map((a) => (a.length > 20 ? short(a, 4) : a)).join(', ')})
            </dd>
            <dt>{m.networkId}</dt>
            <dd>{short(toHex(p.networkId), 8)}</dd>
            <dt>{m.nonce}</dt>
            <dd>{p.nonce}</dd>
            <dt>{m.expires}</dt>
            <dd>
              {fmt(p.expiryLedger)} <span className="note">(+{p.expiryLedger - p.currentLedger} · ≈ 5 min)</span>
            </dd>
          </dl>
          <p className="arrow" aria-hidden="true">
            ↓ SHA-256
          </p>
          <p className="digest">
            <span className="visually-hidden">{m.payload}: </span>
            {toHex(p.payload)}
          </p>
          <Meters
            items={[
              { label: m.size, value: '32 B' },
              { label: m.next, value: t.stages[3].short },
            ]}
          />
        </>
      );
    }
    case 3: {
      const s = data.signature;
      if (!s) return <Waiting />;
      return (
        <>
          <SizeBars
            rows={[
              { label: t.bars.classicSig, bytes: SIZES.ed25519Signature },
              { label: t.bars.pqSig, bytes: s.signature.length, pq: true },
            ]}
          />
          <Lattice bytes={s.signature} layout={SIG_LAYOUT} label={t.lattice.sig} />
          <Bytes hex={toHex(s.signature)} />
          <Meters
            items={[
              { label: m.size, value: `${fmt(s.signature.length)} B` },
              { label: m.vsClassic, value: `×${(s.signature.length / SIZES.ed25519Signature).toFixed(1)}` },
              { label: m.context, value: 'qustody/auth/v2' },
              { label: m.signedIn, value: `${s.millis.toFixed(0)} ms` },
              { label: m.next, value: t.stages[4].short },
            ]}
          />
        </>
      );
    }
    case 4: {
      const v = data.verify;
      if (!v) return <Waiting />;
      if (!v.accepted) {
        return (
          <>
            <p className="verdict no">✕ __check_auth</p>
            <p className="bytes" style={{ maxHeight: 'none', maskImage: 'none' }}>{v.error?.split('\n')[0]}</p>
          </>
        );
      }
      const share = v.instructions! / TX_INSTRUCTION_LIMIT;
      return (
        <>
          <p className="verdict ok">✓ __check_auth · ml_dsa_65_verify</p>
          <div className="gauge" role="img" aria-label={`${(share * 100).toFixed(2)}% ${m.ofLimit}`}>
            <div style={{ width: `${share * 100}%` }} />
          </div>
          <Meters
            items={[
              { label: m.instructions, value: fmt(v.instructions!) },
              { label: m.ofLimit, value: `${(share * 100).toFixed(2)}%` },
              { label: m.next, value: t.stages[5].short },
            ]}
          />
        </>
      );
    }
    default: {
      const s = data.settled;
      if (!s) return <Waiting />;
      return (
        <>
          <p className="verdict ok">✓ {t.process.done}</p>
          <Meters
            items={[
              { label: m.txHash, value: short(s.hash, 10) },
              { label: 'Ledger', value: fmt(s.ledger) },
              { label: m.fee, value: `${xlm(s.feeCharged)} XLM` },
            ]}
          />
          <p>
            <a className="btn" href={`${EXPLORER}/tx/${s.hash}`} target="_blank" rel="noreferrer">
              {m.explorer} ↗
            </a>
          </p>
        </>
      );
    }
  }
}

function Waiting() {
  return <p className="bytes" aria-busy="true">…</p>;
}
