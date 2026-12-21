// Stellar assets use 7 decimals; amounts travel as integer stroops.
const STROOPS = 10_000_000n;

/** Parse "5", "0.25" or "0,25" into stroops. Throws on anything else, including an 8th decimal. */
export function toStroops(amount: string): bigint {
  const m = amount.trim().match(/^(\d+)(?:[.,](\d{1,7}))?$/);
  if (!m) throw new Error('amount');
  return BigInt(m[1]) * STROOPS + BigInt((m[2] ?? '').padEnd(7, '0'));
}

/** Two decimals for display, truncated. */
export function formatAmount(stroops: bigint): string {
  const whole = stroops / STROOPS;
  const frac = (stroops % STROOPS).toString().padStart(7, '0').slice(0, 2);
  return `${whole.toLocaleString('en-US')}.${frac}`;
}
