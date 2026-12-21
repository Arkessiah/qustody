import { useId, useMemo } from 'react';

export type RosetteActivity = 'idle' | 'signing' | 'verified' | 'failed';

interface Props {
  publicKey: Uint8Array;
  label: string;
  /** Live state of the account: a sweep while it signs, a ripple when the chain answers. */
  activity?: RosetteActivity;
}

const RINGS = 24;
const INK = ['var(--ink)', 'var(--ink-2)'];
/** Everything engraved stays inside this radius; the frame and microprint sit outside it. */
const BAND = 308;

function gcd(a: number, b: number): number {
  return b ? gcd(b, a % b) : a;
}

function polyline(points: number, at: (t: number) => [number, number], end = Math.PI * 2): string {
  let path = '';
  for (let i = 0; i <= points; i++) {
    const [x, y] = at((i / points) * end);
    path += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return path;
}

/**
 * A guilloche rosette, the engraved pattern of banknotes, drawn from the public key. Every
 * ring is a hypotrochoid whose radii come from three key bytes; the border band and the
 * microprint come from the same key, so each account gets its own figure and it never
 * changes. Even and odd rings turn in opposite directions, which makes the moiré move.
 * With reduced motion the finished figure shows still.
 */
export function Rosette({ publicKey, label, activity = 'idle' }: Props) {
  const id = useId().replace(/:/g, '');
  const byte = (i: number) => publicKey[i % publicKey.length];

  const figure = useMemo(() => {
    const at = (i: number) => publicKey[i % publicKey.length];
    const rings = Array.from({ length: RINGS }, (_, k) => {
      const R = 120 + (at(k * 3) % 90);
      const r = 20 + (at(k * 3 + 1) % 45);
      const d = 30 + (at(k * 3 + 2) % 80);
      // Farthest point: (R - r) + d ≤ 189 + 109 = 298, inside the band.
      // Close the curve: it repeats after r / gcd(R, r) turns, capped to keep paths small.
      const turns = Math.min(r / gcd(R, r), 12);
      const path = polyline(Math.ceil(turns * 250), (t) => [
        (R - r) * Math.cos(t) + d * Math.cos(((R - r) / r) * t),
        (R - r) * Math.sin(t) - d * Math.sin(((R - r) / r) * t),
      ], Math.PI * 2 * turns);
      return { path, rotate: k * 15, accent: k % 3 === 2, tone: INK[k % 2], delay: k * 90, odd: k % 2 === 1 };
    });
    // Border band: two sine-modulated circles out of phase, the crossing cord of a note's edge.
    // Only bytes 0..71 are read anywhere, so a 72-byte prefix of the key draws the same figure.
    const lobes = 48 + ((at(0) + at(71)) % 24);
    const phase = (at(35) / 255) * Math.PI;
    const band = [0, Math.PI].map((shift) =>
      polyline(1440, (t) => {
        const rr = BAND + 6 * Math.sin(lobes * t + phase + shift);
        return [rr * Math.cos(t), rr * Math.sin(t)];
      }),
    );
    return { rings, band };
  }, [publicKey]);

  const fingerprint = Array.from({ length: 8 }, (_, i) => byte(i).toString(16).padStart(2, '0')).join('').toUpperCase();
  const micro = `QUSTODY · ML-DSA-65 · FIPS 204 · ${fingerprint} · `.repeat(7);

  const layer = (odd: boolean) => (
    <g className={odd ? 'rosette-spin reverse' : 'rosette-spin'}>
      {figure.rings
        .filter((ring) => ring.odd === odd)
        .map((ring) => (
          <path
            key={ring.rotate}
            className="rosette-ring"
            d={ring.path}
            pathLength={1}
            fill="none"
            stroke={ring.accent ? `url(#${id}-ink)` : ring.tone}
            strokeWidth={ring.accent ? 0.8 : 0.45}
            opacity={0.8}
            transform={`rotate(${ring.rotate})`}
            style={{ animationDelay: `${ring.delay}ms` }}
          />
        ))}
    </g>
  );

  return (
    <svg className="rosette" viewBox="-340 -340 680 680" role="img" aria-label={label} data-activity={activity}>
      <style>{`
        .rosette-spin { animation: rosette-spin 240s linear infinite; transform-box: view-box; transform-origin: 0 0; }
        .rosette-spin.reverse { animation-duration: 330s; animation-direction: reverse; }
        .rosette-frame { animation: rosette-spin 600s linear infinite reverse; transform-box: view-box; transform-origin: 0 0; }
        .rosette-ring { stroke-dasharray: 1; stroke-dashoffset: 1; animation: rosette-draw 2.6s cubic-bezier(.45,.05,.2,1) forwards; }
        .rosette-band { stroke-dasharray: 1; stroke-dashoffset: 1; animation: rosette-draw 3.4s 1.2s cubic-bezier(.45,.05,.2,1) forwards; }
        .rosette-sweep { opacity: 0; transition: opacity .4s; animation: rosette-spin 1.8s linear infinite; transform-box: view-box; transform-origin: 0 0; }
        [data-activity='signing'] .rosette-sweep { opacity: 1; }
        [data-activity='signing'] .rosette-spin { animation-duration: 40s; }
        .rosette-ripple { fill: none; stroke-width: 2; opacity: 0; transform-box: view-box; transform-origin: 0 0; }
        [data-activity='verified'] .rosette-ripple { stroke: var(--pass); animation: rosette-ripple 1.6s ease-out 2; }
        [data-activity='failed'] .rosette-ripple { stroke: var(--fail); animation: rosette-ripple 1.2s ease-out 3; }
        @keyframes rosette-draw { to { stroke-dashoffset: 0; } }
        @keyframes rosette-spin { to { transform: rotate(360deg); } }
        @keyframes rosette-ripple { from { opacity: .9; transform: scale(.15); } to { opacity: 0; transform: scale(1); } }
        @media (prefers-reduced-motion: reduce) {
          .rosette-spin, .rosette-frame, .rosette-sweep, .rosette-ripple { animation: none !important; }
          .rosette-ring, .rosette-band { animation: none; stroke-dashoffset: 0; }
        }
      `}</style>
      <defs>
        <linearGradient id={`${id}-ink`} x1="-300" y1="-300" x2="300" y2="300" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="var(--ink)" />
          <stop offset="1" stopColor="var(--intaglio)" />
        </linearGradient>
        <radialGradient id={`${id}-sweep`} cx="0" cy="0" r="300" gradientUnits="userSpaceOnUse">
          <stop offset="0.1" stopColor="var(--intaglio)" stopOpacity="0" />
          <stop offset="1" stopColor="var(--intaglio)" stopOpacity="0.35" />
        </radialGradient>
        <path id={`${id}-micro`} d="M0 -327A327 327 0 1 1 0 327A327 327 0 1 1 0 -327" />
      </defs>

      <g className="rosette-frame">
        <circle r={321} fill="none" stroke="var(--ink-3)" strokeWidth={0.5} />
        <circle r={334} fill="none" stroke="var(--ink-3)" strokeWidth={0.5} />
        <text className="rosette-micro" fontSize={7.2} letterSpacing={1.6} fill="var(--ink-2)">
          <textPath href={`#${id}-micro`}>{micro}</textPath>
        </text>
      </g>
      {figure.band.map((d, i) => (
        <path key={i} className="rosette-band" d={d} pathLength={1} fill="none" stroke="var(--ink-3)" strokeWidth={0.6} />
      ))}
      {layer(false)}
      {layer(true)}
      <path className="rosette-sweep" d="M0 0L300 0A300 300 0 0 0 259.8 -150Z" fill={`url(#${id}-sweep)`} />
      <circle className="rosette-ripple" r={300} />
    </svg>
  );
}
