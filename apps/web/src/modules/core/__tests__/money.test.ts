import { describe, expect, test } from 'bun:test';
import {
  centsToDecimalString,
  convertUsdCentsToBobCents,
  formatMoneyFromCents,
  parseDecimalToCents,
} from '@/shared/lib/money';

describe('shared/lib/money (centavos exactos BOB/USD)', () => {
  test('parses decimals cleanly without floating point drift', () => {
    expect(parseDecimalToCents('19.99')).toBe(1999);
    expect(parseDecimalToCents('64,50')).toBe(6450);
    expect(parseDecimalToCents('100')).toBe(10000);
    expect(centsToDecimalString(1999)).toBe('19.99');
    expect(centsToDecimalString(-250)).toBe('-2.50');
  });

  test('converts USD cents to BOB cents using configurable exchange rate', () => {
    expect(convertUsdCentsToBobCents(1000, 6.96)).toBe(6960);
    expect(convertUsdCentsToBobCents(1000, 10.85)).toBe(10850);
    expect(convertUsdCentsToBobCents(1599, 10.5)).toBe(16790);
  });

  test('formats BOB with Bs prefix in es-BO locale', () => {
    const formatted = formatMoneyFromCents(6450, 'BOB', 'es-BO');
    expect(formatted.startsWith('Bs ')).toBe(true);
    expect(formatted).toContain('64');
    expect(formatted).toContain('50');
  });
});
