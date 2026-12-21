import { useMemo } from 'react';

interface Props {
  publicKey: Uint8Array;
  label: string;
}

const RINGS = 24;
const INK = ['var(--ink)', 'var(--ink-2)', 'var(--intaglio)'];

function gcd(a: number, b: number): number {
  return b ? gcd(b, a % b) : a;
}

/**
 * A guilloche rosette, the engraved pattern of banknotes, drawn from the public key: every
 * ring is a hypotrochoid whose radii come from three key bytes, so each account gets its
 * own figure and it never changes. Rings draw in like an engraving pen, then the figure
 * turns slowly; with reduced motion it shows the finished figure, still.
 */
export function Rosette({ publicKey, label }: Props) {
  const rings = useMemo(() => {
    return Array.from({ length: RINGS }, (_, k) => {
      const R = 120 + (publicKey[k * 3] % 90);
      const r = 20 + (publicKey[k * 3 + 1] % 45);
      const d = 30 + (publicKey[k * 3 + 2] % 80);
      // Farthest point: (R - r) + d ≤ 189 + 109 = 298, inside the 305 half-width viewBox.
      // Close the curve: it repeats after r / gcd(R, r) turns, capped to keep paths small.
      const turns = Math.min(r / gcd(R, r), 12);
      const end = Math.PI * 2 * turns;
      let path = '';
      for (let t = 0; t <= end; t += 0.025) {
        const x = (R - r) * Math.cos(t) + d * Math.cos(((R - r) / r) * t);
        const y = (R - r) * Math.sin(t) - d * Math.sin(((R - r) / r) * t);
        path += `${path ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
      }
      const accent = k % 3 === 2;
      return { path, rotate: k * 15, stroke: INK[accent ? 2 : k % 2], width: accent ? 0.7 : 0.45, delay: k * 90 };
    });
  }, [publicKey]);

  return (
    <svg className="rosette" viewBox="-305 -305 610 610" role="img" aria-label={label}>
      <style>{`
        .rosette-spin { animation: rosette-spin 240s linear infinite; transform-box: view-box; transform-origin: 0 0; }
        .rosette-ring { stroke-dasharray: 1; stroke-dashoffset: 1; animation: rosette-draw 2.6s cubic-bezier(.45,.05,.2,1) forwards; }
        @keyframes rosette-draw { to { stroke-dashoffset: 0; } }
        @keyframes rosette-spin { to { transform: rotate(360deg); } }
      `}</style>
      <g className="rosette-spin">
        {rings.map((ring, k) => (
          <path
            key={k}
            className="rosette-ring"
            d={ring.path}
            pathLength={1}
            fill="none"
            stroke={ring.stroke}
            strokeWidth={ring.width}
            opacity={0.78}
            transform={`rotate(${ring.rotate})`}
            style={{ animationDelay: `${ring.delay}ms` }}
          />
        ))}
      </g>
    </svg>
  );
}
