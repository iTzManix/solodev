import { describe, expect, test } from 'bun:test';
import {
  advanceSubscriptionChargeDate,
  computeAccountImpactCents,
  computeAdjustedOpeningBalanceCents,
  computeBudgetProgress,
  computeConsolidatedWalletTotals,
  computeCooldownUnlockSchedule,
  computeImpliedExchangeRate,
  computeSubscriptionMonthlyBobCents,
  computeSubscriptionReminderDate,
  computeTransactionBobCents,
  computeTransferDestinationCents,
  convertBobCentsToUsdCents,
  formatRemainingCooldown,
} from '@/modules/money/lib/calculations';

describe('modules/money calculations', () => {
  test('converts USD and BOB transaction amounts in integer cents', () => {
    expect(computeTransactionBobCents(5000, 'BOB', 1)).toBe(5000);
    expect(computeTransactionBobCents(1000, 'USD', 6.96)).toBe(6960);
    expect(computeTransactionBobCents(1000, 'USD', 10.5)).toBe(10500);
  });

  test('computes budget progress status thresholds (80% warning, 100% exceeded)', () => {
    expect(computeBudgetProgress(50000, 100000).status).toBe('ok');
    expect(computeBudgetProgress(80000, 100000).status).toBe('warning');
    expect(computeBudgetProgress(100000, 100000).status).toBe('exceeded');
    expect(computeBudgetProgress(120000, 100000).remainingCents).toBe(-20000);
  });

  test('computes monthly equivalent in BOB for weekly, monthly and yearly subscriptions', () => {
    expect(computeSubscriptionMonthlyBobCents(1000, 'USD', 'monthly', 7)).toBe(7000);
    expect(computeSubscriptionMonthlyBobCents(12000, 'BOB', 'yearly', 7)).toBe(1000);
    expect(computeSubscriptionMonthlyBobCents(1000, 'BOB', 'weekly', 7)).toBe(4333);
  });

  test('advances subscription dates clamping month ends properly', () => {
    expect(advanceSubscriptionChargeDate('2026-12-23', 'weekly')).toBe('2026-12-30');
    expect(advanceSubscriptionChargeDate('2027-01-31', 'monthly')).toBe('2027-02-28');
    expect(advanceSubscriptionChargeDate('2024-02-29', 'yearly')).toBe('2025-02-28');
  });

  test('computes subscription reminder date and 48h cooldown schedule in La Paz', () => {
    expect(computeSubscriptionReminderDate('2026-12-25', 2)).toBe('2026-12-23');

    const base = new Date('2026-12-23T16:00:00Z'); // 12:00 La Paz
    const schedule = computeCooldownUnlockSchedule(base, 48, 'America/La_Paz');
    expect(schedule.localDate).toBe('2026-12-25');
    expect(schedule.localTime).toBe('12:00');
  });

  test('formats remaining cooldown status', () => {
    const now = Date.parse('2026-12-23T12:00:00Z');
    expect(formatRemainingCooldown('2026-12-23T11:59:00Z', now).ready).toBe(true);
    expect(formatRemainingCooldown('2026-12-23T14:30:00Z', now).label).toBe('Faltan 2 h 30 m');
  });

  test('converts BOB cents to USD cents using exact integer math', () => {
    expect(convertBobCentsToUsdCents(6960, 6.96)).toBe(1000);
    expect(convertBobCentsToUsdCents(10500, 10.5)).toBe(1000);
    expect(convertBobCentsToUsdCents(10000, 6.96)).toBe(1437);
  });

  test('computes transfer destination across all 4 currency pairs', () => {
    expect(computeTransferDestinationCents(5000, 'BOB', 'BOB', 6.96)).toBe(5000);
    expect(computeTransferDestinationCents(1000, 'USD', 'USD', 6.96)).toBe(1000);
    expect(computeTransferDestinationCents(1000, 'USD', 'BOB', 10.5)).toBe(10500);
    expect(computeTransferDestinationCents(10500, 'BOB', 'USD', 10.5)).toBe(1000);
  });

  test('computes implied USD->BOB exchange rate cleanly', () => {
    expect(computeImpliedExchangeRate(5000, 'BOB', 5000, 'BOB')).toBe(1);
    expect(computeImpliedExchangeRate(1000, 'USD', 10500, 'BOB')).toBe(10.5);
    expect(computeImpliedExchangeRate(10500, 'BOB', 1000, 'USD')).toBe(10.5);
    expect(computeImpliedExchangeRate(10000, 'BOB', 1000, 'USD')).toBe(10);
    expect(() => computeImpliedExchangeRate(0, 'BOB', 100, 'USD')).toThrow();
  });

  test('computes wallet impact in account currency for same and cross-currency tx', () => {
    expect(computeAccountImpactCents(5000, 'BOB', 'BOB', 6.96)).toBe(5000);
    expect(computeAccountImpactCents(1000, 'USD', 'BOB', 10.2)).toBe(10200);
    expect(computeAccountImpactCents(10200, 'BOB', 'USD', 10.2)).toBe(1000);
  });

  test('computes adjusted opening balance without mutating transactions', () => {
    // Current opening 0, current live 120.00, target real 450.00 -> new opening 330.00
    expect(computeAdjustedOpeningBalanceCents(0, 12000, 45000)).toBe(33000);
    // Current opening 500.00, current live 300.00, target real 200.00 -> new opening 400.00
    expect(computeAdjustedOpeningBalanceCents(50000, 30000, 20000)).toBe(40000);
  });

  test('computes consolidated wallet totals ignoring untracked wallets', () => {
    const totals = computeConsolidatedWalletTotals(
      [
        {
          id: '1',
          name: 'Efectivo',
          kind: 'cash',
          currency: 'BOB',
          track_balance: true,
          opening_balance: 0,
          live_balance: 500,
        },
        {
          id: '2',
          name: 'Tarjeta USD',
          kind: 'card',
          currency: 'USD',
          track_balance: true,
          opening_balance: 0,
          live_balance: 100,
        },
        {
          id: '3',
          name: 'Oculta',
          kind: 'bank',
          currency: 'BOB',
          track_balance: false,
          opening_balance: 9999,
          live_balance: null,
        },
      ],
      10,
    );
    expect(totals.bobWalletsTotalCents).toBe(50000);
    expect(totals.usdWalletsTotalCents).toBe(10000);
    expect(totals.totalConsolidatedBobCents).toBe(150000);
    expect(totals.totalConsolidatedUsdCents).toBe(15000);
    expect(totals.trackedCount).toBe(2);
  });
});
