import { useEffect, useRef, useState, type PointerEvent } from 'react';

export interface Segment {
  /** Symbol from FIPS 204, e.g. ρ or c̃. */
  name: string;
  bytes: number;
  accent?: boolean;
  muted?: boolean;
}

/** FIPS 204 encodings for ML-DSA-65: pk = ρ ‖ t₁, sig = c̃ ‖ z ‖ h. */
export const PK_LAYOUT: Segment[] = [
  { name: 'ρ', bytes: 32, accent: true },
  { name: 't₁', bytes: 1920 },
];
export const SIG_LAYOUT: Segment[] = [
  { name: 'c̃', bytes: 48, accent: true },
  { name: 'z', bytes: 3200 },
  { name: 'h', bytes: 61, muted: true },
];

interface Props {
  bytes: Uint8Array;
  layout: Segment[];
  label: string;
}

const REVEAL_MS = 900;

function segmentAt(layout: Segment[], i: number): Segment {
  let end = 0;
  for (const s of layout) {
    end += s.bytes;
    if (i < end) return s;
  }
  return layout[layout.length - 1];
}

/**
 * Every byte of a key or signature as one cell of a grid, darker for higher values, with the
 * FIPS 204 fields told apart. Rows fill in behind a scan line; hovering a cell reads it out.
 */
export function Lattice({ bytes, layout, label }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [cols, setCols] = useState(64);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = canvas.current!;
    const observer = new ResizeObserver(([entry]) => setCols(entry.contentRect.width >= 460 ? 96 : 64));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const el = canvas.current!;
    const ctx = el.getContext('2d');
    if (!ctx) return;
    const css = getComputedStyle(el);
    const color = {
      ink: css.getPropertyValue('--ink').trim(),
      ink2: css.getPropertyValue('--ink-2').trim(),
      accent: css.getPropertyValue('--intaglio').trim(),
      empty: css.getPropertyValue('--paper-3').trim(),
    };
    const width = el.clientWidth;
    const cell = width / cols;
    const rows = Math.ceil(bytes.length / cols);
    const dpr = window.devicePixelRatio || 1;
    el.height = Math.round(rows * cell * dpr);
    el.width = Math.round(width * dpr);
    el.style.height = `${rows * cell}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const drawRow = (row: number) => {
      ctx.clearRect(0, row * cell, width, cell);
      for (let c = 0; c < cols; c++) {
        const i = row * cols + c;
        if (i >= bytes.length) break;
        const seg = segmentAt(layout, i);
        ctx.globalAlpha = 0.14 + (bytes[i] / 255) * 0.86;
        ctx.fillStyle = seg.accent ? color.accent : seg.muted ? color.ink2 : color.ink;
        ctx.fillRect(c * cell, row * cell, cell - 1, cell - 1);
      }
    };

    ctx.clearRect(0, 0, width, rows * cell);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (let r = 0; r < rows; r++) drawRow(r);
      return;
    }
    let frame = 0;
    let drawn = 0;
    const start = performance.now();
    const step = (now: number) => {
      const target = Math.min(rows, Math.ceil(((now - start) / REVEAL_MS) * rows));
      for (; drawn < target; drawn++) drawRow(drawn);
      if (drawn < rows) {
        // Scan line just ahead of the last row drawn, the way a printer head would read.
        ctx.globalAlpha = 1;
        ctx.fillStyle = color.accent;
        ctx.fillRect(0, drawn * cell + cell / 2 - 1, width, 2);
        frame = requestAnimationFrame(step);
      }
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [bytes, layout, cols]);

  function track(e: PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const cell = rect.width / cols;
    const i = Math.floor((e.clientY - rect.top) / cell) * cols + Math.floor((e.clientX - rect.left) / cell);
    setHover(i >= 0 && i < bytes.length ? i : null);
  }

  return (
    <figure className="lattice">
      <canvas ref={canvas} role="img" aria-label={label} onPointerMove={track} onPointerLeave={() => setHover(null)} />
      <figcaption>
        <span className="lattice-legend">
          {layout.map((s) => (
            <span key={s.name} className={s.accent ? 'accent' : undefined}>
              {s.name} · {s.bytes.toLocaleString('en-US')} B
            </span>
          ))}
        </span>
        <span className="lattice-read" aria-hidden="true">
          {hover === null
            ? `${bytes.length.toLocaleString('en-US')} B`
            : `#${hover} · ${segmentAt(layout, hover).name} · 0x${bytes[hover].toString(16).padStart(2, '0')}`}
        </span>
      </figcaption>
    </figure>
  );
}
