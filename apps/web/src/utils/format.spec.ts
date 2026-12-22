import { describe, expect, it } from 'vitest';
import { formatDelta, formatNumber, formatPercent } from './format';

describe('format helpers', () => {
  it('formats counts', () => {
    expect(formatNumber(6824)).toBe('6,824');
    expect(formatNumber(null)).toBe('—');
  });

  it('formats ratio values and missing values', () => {
    expect(formatPercent(0.3849)).toBe('38.5%');
    expect(formatPercent(null)).toBe('—');
    expect(formatDelta(3.2)).toBe('+3.2%');
    expect(formatDelta(-1.5)).toBe('-1.5%');
  });
});
