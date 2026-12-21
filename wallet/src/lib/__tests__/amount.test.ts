import { describe, expect, it } from 'vitest';
import { formatAmount, toStroops } from '../amount';

describe('amounts', () => {
  it('parses whole and decimal amounts, with a dot or a comma', () => {
    expect(toStroops('5')).toBe(50_000_000n);
    expect(toStroops('0.25')).toBe(2_500_000n);
    expect(toStroops('0,25')).toBe(2_500_000n);
    expect(toStroops('1.0000001')).toBe(10_000_001n);
  });

  it('refuses more than 7 decimals, signs and junk', () => {
    for (const bad of ['1.00000001', '-1', '1e3', '', 'abc']) expect(() => toStroops(bad)).toThrow();
  });

  it('formats with two decimals, truncating', () => {
    expect(formatAmount(10_000_000_000n)).toBe('1,000.00');
    expect(formatAmount(1_999_999n)).toBe('0.19');
  });
});
