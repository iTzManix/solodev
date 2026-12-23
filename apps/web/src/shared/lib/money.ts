import type { CurrencyCode } from '@/shared/types/database';
import { DEFAULT_LOCALE } from '@/shared/lib/date';

const DECIMAL_PATTERN = /^-?\d+(?:[.,]\d{1,2})?$/;

/**
 * Parses a decimal money string or number into exact integer cents (no float drift).
 */
export function parseDecimalToCents(input: string | number): number {
  const raw = typeof input === 'number' ? input.toFixed(2) : input.trim();
  if (!DECIMAL_PATTERN.test(raw)) {
    throw new Error(`Monto inválido: "${raw}"`);
  }
  const normalized = raw.replace(',', '.');
  const negative = normalized.startsWith('-');
  const unsigned = negative ? normalized.slice(1) : normalized;
  const [wholePart = '0', fracPart = ''] = unsigned.split('.');
  const cents = Number.parseInt(wholePart, 10) * 100 + Number.parseInt(fracPart.padEnd(2, '0'), 10);
  return negative ? -cents : cents;
}

export function centsToDecimalString(cents: number): string {
  if (!Number.isInteger(cents)) {
    throw new Error(`Los centavos deben ser enteros: ${cents}`);
  }
  const negative = cents < 0;
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100);
  const frac = (abs % 100).toString().padStart(2, '0');
  return `${negative ? '-' : ''}${whole}.${frac}`;
}

/**
 * Converts USD cents to BOB cents using a decimal exchange rate (up to 4 decimals),
 * operating strictly with integer math.
 */
export function convertUsdCentsToBobCents(usdCents: number, exchangeRate: number): number {
  if (!Number.isInteger(usdCents)) {
    throw new Error('usdCents debe ser entero.');
  }
  if (!Number.isFinite(exchangeRate) || exchangeRate <= 0) {
    throw new Error('La tasa de cambio debe ser mayor a 0.');
  }
  const rateScaled = Math.round(exchangeRate * 10000);
  return Math.round((usdCents * rateScaled) / 10000);
}

export function formatMoneyFromCents(
  cents: number,
  currency: CurrencyCode = 'BOB',
  locale: string = DEFAULT_LOCALE,
): string {
  const amount = cents / 100;
  if (currency === 'BOB') {
    const formatted = new Intl.NumberFormat(locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
    return `Bs ${formatted}`;
  }
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}
