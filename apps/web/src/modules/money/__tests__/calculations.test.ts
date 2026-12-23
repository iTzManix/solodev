import { describe, expect, test } from 'bun:test';
import {
  advanceSubscriptionChargeDate,
  computeBudgetProgress,
  computeCooldownUnlockSchedule,
  computeSubscriptionMonthlyBobCents,
  computeSubscriptionReminderDate,
  computeTransactionBobCents,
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
});
