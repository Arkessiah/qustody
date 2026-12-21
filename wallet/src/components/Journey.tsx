import type { Copy } from '../lib/i18n';

export type JourneyStep = 'key' | 'fund' | 'activate' | 'move';
const ORDER: JourneyStep[] = ['key', 'fund', 'activate', 'move'];

interface Props {
  t: Copy;
  done: Record<JourneyStep, boolean>;
  /** What is running now, already worded, e.g. "Transfer · 3/6 Signature". */
  running: string | null;
}

/**
 * The account's road from key to first payment, kept in view at the top of the page. It
 * marks what is done, what comes next, and what the wallet is doing at this very moment.
 */
export function Journey({ t, done, running }: Props) {
  const j = t.journey;
  const next = ORDER.find((s) => !done[s]);
  return (
    <nav className="journey" aria-label={j.label} data-tour="journey">
      <ol>
        {ORDER.map((s, i) => {
          const state = done[s] ? 'done' : s === next ? 'next' : 'todo';
          return (
            <li key={s} data-state={state} aria-current={s === next ? 'step' : undefined}>
              <span className="journey-dot" aria-hidden="true">
                {done[s] ? '✓' : i + 1}
              </span>
              <span className="journey-name">{j.steps[s]}</span>
            </li>
          );
        })}
      </ol>
      <p className="journey-now" role="status">
        {running ? (
          <>
            <span className="journey-spin" aria-hidden="true" />
            {running}
          </>
        ) : next ? (
          <>
            {j.now}: <b>{j.steps[next]}</b>
          </>
        ) : (
          <b>{j.ready}</b>
        )}
      </p>
    </nav>
  );
}
