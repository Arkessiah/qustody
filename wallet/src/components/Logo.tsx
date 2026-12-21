import { useEffect, useState } from 'react';

/**
 * Wordmark: an orange Q with three particles on crossed elliptical paths, a rule, then
 * USTODY. The paths are not drawn; only the particles move, so it reads as a letter first
 * and an atom second. Screen readers get the name once, from the label.
 */
const ORBITS = [
  { tilt: 25, dur: 2.4, r: 2, reverse: false, accent: false },
  { tilt: -35, dur: 3.1, r: 2, reverse: true, accent: false },
  { tilt: 90, dur: 3.8, r: 1.6, reverse: false, accent: true },
];

/** SMIL ignores the reduced-motion media query, so the particles are parked by hand. */
function useStill(): boolean {
  const [still, setStill] = useState(false);
  useEffect(() => {
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setStill(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);
  return still;
}

export function Logo({ className = '' }: { className?: string }) {
  const still = useStill();
  return (
    <span className={`logo ${className}`} role="img" aria-label="Qustody">
      <span className="logo-q" aria-hidden="true">
        Q
        <svg viewBox="-30 -30 60 60">
          {ORBITS.map((o) => (
            <g key={o.tilt} transform={`rotate(${o.tilt})`}>
              <circle className={o.accent ? 'logo-e accent' : 'logo-e'} r={o.r} cx={still ? (o.reverse ? -27 : 27) : 0}>
                {!still && (
                  <animateMotion
                    dur={`${o.dur}s`}
                    repeatCount="indefinite"
                    path={o.reverse ? 'M-27 0A27 10 0 1 1 27 0A27 10 0 1 1 -27 0' : 'M27 0A27 10 0 1 1 -27 0A27 10 0 1 1 27 0'}
                  />
                )}
              </circle>
            </g>
          ))}
        </svg>
      </span>
      <span className="logo-rule" aria-hidden="true" />
      <span className="logo-word" aria-hidden="true">
        USTODY
      </span>
    </span>
  );
}
