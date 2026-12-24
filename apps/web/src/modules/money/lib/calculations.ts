import { addDays, DEFAULT_TIMEZONE, getLocalDateString, getLocalTimeString } from '@/shared/lib/date';
import { convertUsdCentsToBobCents, formatMoneyFromCents } from '@/shared/lib/money';
import type {
  AccountKind,
  AccountWithBalance,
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

/**
 * Converts BOB cents to USD cents using a USD->BOB exchange rate (up to 4 decimals)
 * with strictly integer math.
 */
export function convertBobCentsToUsdCents(bobCents: number, exchangeRate: number): number {
  if (!Number.isInteger(bobCents)) {
    throw new Error('bobCents debe ser entero.');
  }
  if (!Number.isFinite(exchangeRate) || exchangeRate <= 0) {
    throw new Error('La tasa de cambio debe ser mayor a 0.');
  }
  const rateScaled = Math.round(exchangeRate * 10000);
  return Math.round((bobCents * 10000) / rateScaled);
}

export function computeTransferDestinationCents(
  sourceCents: number,
  sourceCurrency: CurrencyCode,
  destCurrency: CurrencyCode,
  exchangeRate: number,
): number {
  if (sourceCurrency === destCurrency) return sourceCents;
  if (sourceCurrency === 'USD' && destCurrency === 'BOB') {
    return convertUsdCentsToBobCents(sourceCents, exchangeRate);
  }
  return convertBobCentsToUsdCents(sourceCents, exchangeRate);
}

export function computeImpliedExchangeRate(
  sourceCents: number,
  sourceCurrency: CurrencyCode,
  destCents: number,
  destCurrency: CurrencyCode,
): number {
  if (sourceCents <= 0 || destCents <= 0) {
    throw new Error('Los montos origen y destino deben ser mayores a 0.');
  }
  if (sourceCurrency === destCurrency) return 1;
  const rawRate =
    sourceCurrency === 'USD' ? destCents / sourceCents : sourceCents / destCents;
  return Math.round(rawRate * 10000) / 10000;
}

export function computeAccountImpactCents(
  amountCents: number,
  txCurrency: CurrencyCode,
  accountCurrency: CurrencyCode,
  exchangeRate: number,
): number {
  return computeTransferDestinationCents(amountCents, txCurrency, accountCurrency, exchangeRate);
}

export function computeAdjustedOpeningBalanceCents(
  currentOpeningCents: number,
  currentLiveCents: number,
  targetBalanceCents: number,
): number {
  return currentOpeningCents + (targetBalanceCents - currentLiveCents);
}

export function computeConsolidatedWalletTotals(
  balances: AccountWithBalance[],
  defaultUsdBobRate: number,
): {
  bobWalletsTotalCents: number;
  usdWalletsTotalCents: number;
  totalConsolidatedBobCents: number;
  totalConsolidatedUsdCents: number;
  trackedCount: number;
} {
  const safeRate =
    Number.isFinite(defaultUsdBobRate) && defaultUsdBobRate > 0 ? defaultUsdBobRate : 6.96;

  let bobWalletsTotalCents = 0;
  let usdWalletsTotalCents = 0;
  let trackedCount = 0;

  for (const acc of balances) {
    if (!acc.track_balance || acc.live_balance === null || acc.live_balance === undefined) {
      continue;
    }
    const cents = Math.round(Number(acc.live_balance) * 100);
    if (acc.currency === 'USD') {
      usdWalletsTotalCents += cents;
    } else {
      bobWalletsTotalCents += cents;
    }
    trackedCount += 1;
  }

  const usdInBobCents =
    usdWalletsTotalCents === 0 ? 0 : convertUsdCentsToBobCents(usdWalletsTotalCents, safeRate);
  const bobInUsdCents =
    bobWalletsTotalCents === 0 ? 0 : convertBobCentsToUsdCents(bobWalletsTotalCents, safeRate);

  return {
    bobWalletsTotalCents,
    usdWalletsTotalCents,
    totalConsolidatedBobCents: bobWalletsTotalCents + usdInBobCents,
    totalConsolidatedUsdCents: usdWalletsTotalCents + bobInUsdCents,
    trackedCount,
  };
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
