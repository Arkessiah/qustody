import { useEffect, useRef, useState } from 'react';

interface Shown {
  text: string;
  x: number;
  y: number;
  below: boolean;
}

const HOVER_DELAY = 350;
const MARGIN = 8;

/**
 * One tooltip for the whole page, positioned `fixed` and clamped to the viewport so it can
 * never widen the page on a 320 px screen. Shown on mouse hover and on keyboard focus;
 * touch gets nothing here, so nothing essential may live only in a tip.
 */
export function Tips() {
  const [shown, setShown] = useState<Shown | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const timer = useRef(0);

  useEffect(() => {
    const target = (e: Event) => (e.target instanceof Element ? e.target.closest<HTMLElement>('[data-tip]') : null);
    const place = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      const below = r.top < 90;
      setShown({ text: el.dataset.tip ?? '', x: r.left + r.width / 2, y: below ? r.bottom + 10 : r.top - 10, below });
    };
    const hide = () => {
      clearTimeout(timer.current);
      setShown(null);
    };
    const over = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const el = target(e);
      clearTimeout(timer.current);
      if (!el) return setShown(null);
      timer.current = window.setTimeout(() => place(el), HOVER_DELAY);
    };
    const focus = (e: FocusEvent) => {
      const el = target(e);
      if (el?.matches(':focus-visible')) place(el);
      else hide();
    };
    const key = (e: KeyboardEvent) => e.key === 'Escape' && hide();
    document.addEventListener('pointerover', over);
    document.addEventListener('focusin', focus);
    document.addEventListener('focusout', hide);
    document.addEventListener('pointerdown', hide);
    document.addEventListener('keydown', key);
    window.addEventListener('scroll', hide, { passive: true });
    return () => {
      clearTimeout(timer.current);
      document.removeEventListener('pointerover', over);
      document.removeEventListener('focusin', focus);
      document.removeEventListener('focusout', hide);
      document.removeEventListener('pointerdown', hide);
      document.removeEventListener('keydown', key);
      window.removeEventListener('scroll', hide);
    };
  }, []);

  // Clamp after layout, once the real width of the text is known.
  useEffect(() => {
    const el = box.current;
    if (!el || !shown) return;
    const w = el.offsetWidth;
    const left = Math.min(Math.max(shown.x - w / 2, MARGIN), window.innerWidth - w - MARGIN);
    el.style.left = `${left}px`;
    el.style.top = shown.below ? `${shown.y}px` : `${shown.y - el.offsetHeight}px`;
    el.style.visibility = 'visible';
  }, [shown]);

  if (!shown) return null;
  return (
    <div ref={box} className="tip" role="tooltip" style={{ visibility: 'hidden' }}>
      {shown.text}
    </div>
  );
}
