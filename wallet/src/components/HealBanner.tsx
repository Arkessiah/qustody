import { useEffect, useState } from 'react';
import { HEAL_PATH } from '../lib/config';
import type { Copy } from '../lib/i18n';

interface HealState {
  ready: boolean;
  pending: string[];
}

type Phase = { kind: 'idle' } | { kind: 'restoring'; pending: string[] } | { kind: 'restored' } | { kind: 'failed' };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * After a testnet reset Qustody's contracts are gone. The hosted wallet asks the site's
 * /api/heal on load; if something is missing it runs the restoring steps one by one (each
 * POST does one) and says so. Healthy, unreachable or local: it shows nothing.
 */
export function HealBanner({ t }: { t: Copy['heal'] }) {
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });

  useEffect(() => {
    if (!HEAL_PATH) return;
    let stop = false;
    (async () => {
      const first = await fetch(HEAL_PATH, { cache: 'no-store' }).catch(() => null);
      // An error here is a network problem, not a reset: stay quiet.
      if (!first?.ok) return;
      let state = (await first.json()) as HealState;
      if (state.ready) return;
      for (let i = 0; i < 20 && !stop && !state.ready; i++) {
        setPhase({ kind: 'restoring', pending: state.pending });
        const r = await fetch(HEAL_PATH, { method: 'POST' }).catch(() => null);
        if (r?.ok) {
          state = ((await r.json()) as { state: HealState }).state;
        } else {
          // 429 or a lost race with another visitor: wait, then read the state again.
          await sleep(Number(r?.headers.get('Retry-After') ?? '3') * 1000);
          const again = await fetch(HEAL_PATH, { cache: 'no-store' }).catch(() => null);
          if (again?.ok) state = (await again.json()) as HealState;
        }
      }
      if (!stop) setPhase(state.ready ? { kind: 'restored' } : { kind: 'failed' });
    })();
    return () => {
      stop = true;
    };
  }, []);

  if (phase.kind === 'idle') return null;
  return (
    <div className={`heal-banner ${phase.kind}`} role="status" aria-live="polite">
      {phase.kind === 'restoring' && (
        <>
          <strong>{t.restoring}</strong> {t.step} <span className="mono">{t.steps[phase.pending[0]] ?? phase.pending[0] ?? '…'}</span>
        </>
      )}
      {phase.kind === 'restored' && <strong>{t.restored}</strong>}
      {phase.kind === 'failed' && <strong>{t.failed}</strong>}
    </div>
  );
}
