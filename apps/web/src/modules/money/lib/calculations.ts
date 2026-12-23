import { addDays, DEFAULT_TIMEZONE, getLocalDateString, getLocalTimeString } from '@/shared/lib/date';
import { convertUsdCentsToBobCents, formatMoneyFromCents } from '@/shared/lib/money';
import type {
  AccountKind,
  BudgetPeriod,
  CurrencyCode,
  SubscriptionCycle,
  TransactionKind,
  VentureStage,
} from '@/modules/money/types';

export const ACCOUNT_KIND_LABELS: Record<AccountKind, string> = {
  cash: 'Efectivo',
  bank: 'Banco / QR',
  card: 'Tarjeta',
  wallet: 'Billetera digital',
};

export const TRANSACTION_KIND_LABELS: Record<TransactionKind, string> = {
  expense: 'Gasto',
  income: 'Ingreso',
  transfer: 'Transferencia',
};

export const BUDGET_PERIOD_LABELS: Record<BudgetPeriod, string> = {
  weekly: 'Semanal',
  monthly: 'Mensual',
};

export const SUBSCRIPTION_CYCLE_LABELS: Record<SubscriptionCycle, string> = {
  weekly: 'Semanal',
  monthly: 'Mensual',
  yearly: 'Anual',
};

export const VENTURE_STAGE_LABELS: Record<VentureStage, string> = {
  idea: 'Idea',
  validating: 'Validando',
  building: 'Construyendo',
  launched: 'Lanzado',
  paused: 'En pausa',
};

export function computeTransactionBobCents(
  amountCents: number,
  currency: CurrencyCode,
  exchangeRate: number,
): number {
  if (currency === 'BOB') return amountCents;
  return convertUsdCentsToBobCents(amountCents, exchangeRate);
}

export function computeBudgetProgress(
  spentCents: number,
  limitCents: number,
): { pct: number; status: 'ok' | 'warning' | 'exceeded'; remainingCents: number } {
  const safeLimit = Math.max(1, limitCents);
  const pct = Math.round((spentCents / safeLimit) * 1000) / 10;
  const remainingCents = limitCents - spentCents;
  const status = spentCents >= limitCents ? 'exceeded' : spentCents >= limitCents * 0.8 ? 'warning' : 'ok';
  return { pct, status, remainingCents };
}

export function computeSubscriptionMonthlyBobCents(
  amountCents: number,
  currency: CurrencyCode,
  cycle: SubscriptionCycle,
  usdBobRate: number,
): number {
  const bobCents = computeTransactionBobCents(amountCents, currency, usdBobRate);
  if (cycle === 'weekly') return Math.round(bobCents * (52 / 12));
  if (cycle === 'yearly') return Math.round(bobCents / 12);
  return bobCents;
}

/**
 * Advances a YYYY-MM-DD local date by one subscription cycle without timezone drift.
 */
export function advanceSubscriptionChargeDate(
  localDate: string,
  cycle: SubscriptionCycle,
): string {
  if (cycle === 'weekly') {
    return addDays(localDate, 7);
  }

  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(localDate.trim());
  if (!parts || !parts[1] || !parts[2] || !parts[3]) {
    throw new Error(`Fecha inválida: "${localDate}"`);
  }
  const year = Number.parseInt(parts[1], 10);
  const month = Number.parseInt(parts[2], 10);
  const day = Number.parseInt(parts[3], 10);

  if (cycle === 'yearly') {
    const nextYear = year + 1;
    const maxDay = new Date(Date.UTC(nextYear, month, 0)).getUTCDate();
    const clampedDay = Math.min(day, maxDay);
    return `${nextYear.toString().padStart(4, '0')}-${month.toString().padStart(2, '0')}-${clampedDay.toString().padStart(2, '0')}`;
  }

  // Monthly
  const nextMonthTotal = month; // 0-indexed next month in Date.UTC
  const nextYear = year + Math.floor(nextMonthTotal / 12);
  const nextMonth = (nextMonthTotal % 12) + 1;
  const maxDay = new Date(Date.UTC(nextYear, nextMonth, 0)).getUTCDate();
  const clampedDay = Math.min(day, maxDay);
  return `${nextYear.toString().padStart(4, '0')}-${nextMonth.toString().padStart(2, '0')}-${clampedDay.toString().padStart(2, '0')}`;
}

export function computeSubscriptionReminderDate(
  nextChargeOn: string,
  remindDaysBefore: number,
): string {
  const safeDays = Math.max(0, Math.min(30, Math.round(remindDaysBefore)));
  return addDays(nextChargeOn, -safeDays);
}

export function computeCooldownUnlockSchedule(
  now: Date = new Date(),
  hours = 48,
  timeZone: string = DEFAULT_TIMEZONE,
): { unlocksAtIso: string; localDate: string; localTime: string } {
  const unlocksAt = new Date(now.getTime() + hours * 3_600_000);
  return {
    unlocksAtIso: unlocksAt.toISOString(),
    localDate: getLocalDateString(unlocksAt, timeZone),
    localTime: getLocalTimeString(unlocksAt, timeZone),
  };
}

export function formatRemainingCooldown(
  unlocksAtIso: string,
  nowMs: number = Date.now(),
): { ready: boolean; label: string } {
  const diffMs = new Date(unlocksAtIso).getTime() - nowMs;
  if (diffMs <= 0) {
    return { ready: true, label: 'Listo para decidir' };
  }
  const totalMinutes = Math.ceil(diffMs / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours === 0) {
    return { ready: false, label: `Faltan ${mins} m` };
  }
  if (mins === 0) {
    return { ready: false, label: `Faltan ${hours} h` };
  }
  return { ready: false, label: `Faltan ${hours} h ${mins} m` };
}

export function formatAmountBob(amount: number): string {
  const cents = Math.round(Number(amount || 0) * 100);
  return formatMoneyFromCents(cents, 'BOB');
}

export function formatAmountInCurrency(amount: number, currency: CurrencyCode): string {
  const cents = Math.round(Number(amount || 0) * 100);
  return formatMoneyFromCents(cents, currency);
}
