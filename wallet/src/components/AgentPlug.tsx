import { useEffect, useState } from 'react';

export type PlugState = 'idle' | 'connecting' | 'authorizing' | 'authorized' | 'revoked';

export interface PlugLabels {
  agent: string;
  wallet: string;
  idle: string;
  connecting: string;
  authorizing: string;
  authorized: string;
  revoked: string;
}

interface Props {
  labels: PlugLabels;
  state: PlugState;
  /** Short limit tags shown on the cable, e.g. "≤ 0.5 USDC". */
  limits?: string[];
}

const CABLE = 'M132 100C200 142 278 58 344 100';
const CABLE_BACK = 'M344 100C278 58 200 142 132 100';

function useStill(): boolean {
  const [still, setStill] = useState(false);
  useEffect(() => setStill(matchMedia('(prefers-reduced-motion: reduce)').matches), []);
  return still;
}

/**
 * An agent plugging into the account. The robot holds a cable; proposing limits runs it to
 * the account's socket, the main key's signature travels back along it, and once settled
 * the link holds within the limits. Revoking pulls the plug.
 */
export function AgentPlug({ labels: p, state, limits = [] }: Props) {
  const still = useStill();
  const linked = state === 'connecting' || state === 'authorizing' || state === 'authorized';
  return (
    <figure className="plug" data-state={state}>
      <svg viewBox="0 0 480 150" role="img" aria-label={`${p.agent} → ${p.wallet}: ${p[state]}`}>
        {/* Robot */}
        <g className="plug-robot">
          <line x1="65" y1="18" x2="65" y2="32" stroke="var(--ink)" strokeWidth="2" />
          <circle className="plug-bulb" cx="65" cy="14" r="5" />
          <rect x="38" y="32" width="54" height="40" rx="10" fill="var(--paper)" stroke="var(--ink)" strokeWidth="2" />
          <g className="plug-eyes">
            {state === 'authorized' ? (
              <>
                <path d="M51 54q5-6 10 0" fill="none" stroke="var(--ink)" strokeWidth="2.4" strokeLinecap="round" />
                <path d="M69 54q5-6 10 0" fill="none" stroke="var(--ink)" strokeWidth="2.4" strokeLinecap="round" />
              </>
            ) : (
              <>
                <circle cx="56" cy="52" r="4.5" fill="var(--ink)" />
                <circle cx="74" cy="52" r="4.5" fill="var(--ink)" />
              </>
            )}
          </g>
          <rect x="58" y="72" width="14" height="5" fill="var(--ink)" />
          <rect x="34" y="77" width="62" height="46" rx="10" fill="var(--paper-2)" stroke="var(--ink)" strokeWidth="2" />
          <rect x="48" y="90" width="34" height="5" rx="2.5" fill="var(--ink-3)" />
          <rect x="48" y="101" width="22" height="5" rx="2.5" fill="var(--ink-3)" />
          <path d="M96 96L116 100" stroke="var(--ink)" strokeWidth="5" strokeLinecap="round" />
          <circle cx="119" cy="100" r="5.5" fill="var(--ink)" />
        </g>

        {/* Cable: a dashed stub at rest, the full run once limits are proposed */}
        <path className="plug-stub" d="M124 100c8 6 10 16 4 26" fill="none" stroke="var(--ink-2)" strokeWidth="3" strokeLinecap="round" />
        <path className="plug-cable" d={CABLE} pathLength={1} fill="none" strokeWidth="3" strokeLinecap="round" />
        <rect className="plug-head" x="331" y="94" width="13" height="12" rx="2" />

        {/* Limits riding on the cable */}
        {limits.length > 0 && linked && (
          <text className="plug-limits" x="238" y="66" textAnchor="middle">
            {limits.join('  ·  ')}
          </text>
        )}

        {/* The main key's signature travelling back to the agent */}
        {state === 'authorizing' &&
          !still &&
          [0, 0.4, 0.8].map((delay) => (
            <circle key={delay} r="4.5" fill="var(--intaglio)">
              <animateMotion dur="1.2s" begin={`${delay}s`} repeatCount="indefinite" path={CABLE_BACK} />
            </circle>
          ))}

        {/* Account */}
        <rect x="344" y="38" width="112" height="84" rx="12" fill="var(--paper)" stroke="var(--ink)" strokeWidth="2" />
        <rect className="plug-socket" x="338" y="91" width="10" height="18" rx="2" />
        <text x="400" y="92" textAnchor="middle" fontSize="38" fontWeight="700" fill="var(--intaglio-ink)">
          Q
        </text>
        <text x="400" y="112" textAnchor="middle" fontSize="9" letterSpacing="1.6" fill="var(--ink-2)" fontFamily="var(--mono)">
          ML-DSA
        </text>
        {state === 'authorized' && (
          <g className="plug-badge">
            <circle cx="452" cy="40" r="12" fill="var(--pass)" />
            <path d="M446 40l4 4 8-8" fill="none" stroke="var(--paper)" strokeWidth="2.6" strokeLinecap="round" />
          </g>
        )}
        {state === 'revoked' && (
          <g className="plug-badge">
            <circle cx="452" cy="40" r="12" fill="var(--fail)" />
            <path d="M447 35l10 10M457 35l-10 10" stroke="var(--paper)" strokeWidth="2.6" strokeLinecap="round" />
          </g>
        )}
      </svg>
      <figcaption role="status">{p[state]}</figcaption>
    </figure>
  );
}
