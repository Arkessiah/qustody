import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

export interface TourStep {
  /** Value of the `data-tour` attribute on the element to point at. */
  target: string;
  title: string;
  body: string;
}

interface Labels {
  next: string;
  back: string;
  skip: string;
  finish: string;
  count: (i: number, n: number) => string;
}

interface Props {
  steps: TourStep[];
  labels: Labels;
  onClose(): void;
}

const PAD = 8;
const GAP = 14;

function find(target: string): HTMLElement | null {
  const el = document.querySelector<HTMLElement>(`[data-tour="${target}"]`);
  return el && el.getClientRects().length > 0 ? el : null;
}

/**
 * Guided tour: dims the page, cuts a lit window around one element at a time and explains
 * it in a card next to it. Steps whose element is not on screen (Agents before the account
 * exists, for instance) are dropped when the tour opens. Esc or Skip closes it.
 */
export function Tour({ steps, labels, onClose }: Props) {
  const [live] = useState(() => steps.filter((s) => find(s.target)));
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const primary = useRef<HTMLButtonElement>(null);
  const step = live[index];

  const measure = useCallback(() => {
    const el = step && find(step.target);
    setRect(el ? el.getBoundingClientRect() : null);
  }, [step]);

  useEffect(() => {
    if (!step) return onClose();
    const el = find(step.target);
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    el?.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' });
    measure();
    primary.current?.focus({ preventScroll: true });
    let frame = 0;
    const onMove = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    window.addEventListener('scroll', onMove, { passive: true });
    window.addEventListener('resize', onMove);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onMove);
      window.removeEventListener('resize', onMove);
    };
  }, [step, measure, onClose]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setIndex((i) => Math.min(i + 1, live.length - 1));
      if (e.key === 'ArrowLeft') setIndex((i) => Math.max(i - 1, 0));
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [live.length, onClose]);

  // The card goes below the element when there is room, above it otherwise, always on screen.
  useLayoutEffect(() => {
    const el = card.current;
    if (!el || !rect) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const below = rect.bottom + GAP + h < vh || rect.top - GAP - h < 0;
    const top = below ? Math.min(rect.bottom + GAP, vh - h - PAD) : rect.top - GAP - h;
    const left = Math.min(Math.max(rect.left + rect.width / 2 - w / 2, PAD), vw - w - PAD);
    el.style.top = `${Math.max(top, PAD)}px`;
    el.style.left = `${left}px`;
  }, [rect, index]);

  if (!step) return null;
  const last = index === live.length - 1;

  return (
    <div className="tour" role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-body">
      {rect && (
        <div
          className="tour-spot"
          style={{ top: rect.top - PAD, left: rect.left - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 }}
        />
      )}
      <div ref={card} className="tour-card">
        <p className="tour-count">{labels.count(index + 1, live.length)}</p>
        <h2 id="tour-title">{step.title}</h2>
        <p id="tour-body">{step.body}</p>
        <div className="tour-dots" aria-hidden="true">
          {live.map((s, i) => (
            <span key={s.target} data-on={i === index} />
          ))}
        </div>
        <div className="actions">
          <button ref={primary} type="button" className="btn primary small" onClick={() => (last ? onClose() : setIndex(index + 1))}>
            {last ? labels.finish : labels.next}
          </button>
          {index > 0 && (
            <button type="button" className="btn small" onClick={() => setIndex(index - 1)}>
              {labels.back}
            </button>
          )}
          {!last && (
            <button type="button" className="btn quiet small" onClick={onClose}>
              {labels.skip}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
