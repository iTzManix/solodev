import { getBackendClient } from '@/shared/lib/backend-client';
import { DEFAULT_TIMEZONE, getLocalDateString } from '@/shared/lib/date';
import { logger } from '@/shared/lib/logger';
import { centsToDecimalString, parseDecimalToCents } from '@/shared/lib/money';
import { createReminder, deleteReminder } from '@/modules/notifications';
import {
  advanceSubscriptionChargeDate,
  computeAdjustedOpeningBalanceCents,
  computeCooldownUnlockSchedule,
  computeSubscriptionReminderDate,
  computeTransactionBobCents,
  formatAmountInCurrency,
} from '@/modules/money/lib/calculations';
import type {
  AccountKind,
  AccountRow,
  BoardRow,
  BudgetPeriod,
  BudgetRow,
  CurrencyCode,
  MoneyCategoryRow,
  MoneyOverviewPayload,
  PurchaseCooldownRow,
  SubscriptionCycle,
  SubscriptionRow,
  TransactionFilters,
  TransactionKind,
  TransactionRow,
  VentureRow,
  VentureStage,
} from '@/modules/money/types';

type Result<T> = { ok: true; data: T; warning?: string } | { ok: false; error: string };

export async function ensureMoneyBootstrap(): Promise<
  Result<{ accounts: AccountRow[]; categories: MoneyCategoryRow[] }>
> {
  const client = getBackendClient();
  const { data, error } = await client.rpc('ensure_money_bootstrap');
  if (error || !data) {
    logger.error('money.bootstrap.failed', { code: error?.code });
    return { ok: false, error: 'No se pudo inicializar cuentas y categorías.' };
  }
  return {
    ok: true,
    data: data as { accounts: AccountRow[]; categories: MoneyCategoryRow[] },
  };
}

export async function fetchMoneyOverview(
  referenceDate: string,
): Promise<Result<MoneyOverviewPayload>> {
  const client = getBackendClient();
  const { data, error } = await client.rpc('money_overview', {
    p_reference_date: referenceDate,
  });
  if (error || !data) {
    logger.error('money.overview.failed', { code: error?.code });
    return { ok: false, error: 'No se pudo cargar el resumen financiero.' };
  }
  return { ok: true, data: data as MoneyOverviewPayload };
}

export async function listTransactions(
  filters: TransactionFilters = {},
): Promise<Result<TransactionRow[]>> {
  const client = getBackendClient();
  const limit = filters.limit ?? 40;
  const offset = filters.offset ?? 0;

  let query = client
    .from('transactions')
    .select('*')
    .is('archived_at', null)
    .order('local_date', { ascending: false })
    .order('occurred_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (filters.kind && filters.kind !== 'all') {
    query = query.eq('kind', filters.kind);
  }
  if (filters.categoryId) {
    query = query.eq('category_id', filters.categoryId);
  }
  if (filters.accountId) {
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        filters.accountId,
      );
    if (isUuid) {
      query = query.or(
        `account_id.eq.${filters.accountId},transfer_account_id.eq.${filters.accountId}`,
      );
    }
  }
  if (filters.ventureId) {
    query = query.eq('venture_id', filters.ventureId);
  }
  if (filters.search && filters.search.trim()) {
    const safe = filters.search.trim().replaceAll(/[%,()]/g, '');
    if (safe) {
      query = query.or(`description.ilike.%${safe}%,merchant.ilike.%${safe}%`);
    }
  }

  const { data, error } = await query;
  if (error || !data) {
    logger.error('money.transactions.list_failed', { code: error?.code });
    return { ok: false, error: 'No se pudieron cargar los movimientos.' };
  }
  return { ok: true, data };
}

export async function saveTransaction(input: {
  id?: string;
  kind: TransactionKind;
  amount: number;
  currency: CurrencyCode;
  exchange_rate: number;
  account_id?: string | null;
  transfer_account_id?: string | null;
  transfer_amount?: number | null;
  category_id?: string | null;
  venture_id?: string | null;
  subscription_id?: string | null;
  local_date: string;
  description: string;
  merchant: string;
  notes: string;
}): Promise<Result<TransactionRow>> {
  const client = getBackendClient();
  const amountCents = parseDecimalToCents(input.amount);
  const safeRate =
    Number.isFinite(input.exchange_rate) && input.exchange_rate > 0
      ? Math.round(input.exchange_rate * 10000) / 10000
      : 1;
  const bobCents = computeTransactionBobCents(amountCents, input.currency, safeRate);
  const amountNum = Number(centsToDecimalString(amountCents));
  const amountBobNum = Number(centsToDecimalString(bobCents));
  const transferAmountNum =
    input.kind === 'transfer' && input.transfer_amount != null
      ? Number(centsToDecimalString(parseDecimalToCents(input.transfer_amount)))
      : null;

  const payload = {
    kind: input.kind,
    amount: amountNum,
    currency: input.currency,
    exchange_rate: safeRate,
    amount_bob: amountBobNum,
    account_id: input.account_id ?? null,
    transfer_account_id: input.kind === 'transfer' ? (input.transfer_account_id ?? null) : null,
    transfer_amount: transferAmountNum,
    category_id: input.kind === 'transfer' ? null : (input.category_id ?? null),
    venture_id: input.venture_id ?? null,
    subscription_id: input.subscription_id ?? null,
    local_date: input.local_date,
    description: input.description.trim(),
    merchant: input.merchant.trim(),
    notes: input.notes.trim(),
  };

  if (input.id) {
    const { data, error } = await client
      .from('transactions')
      .update(payload)
      .eq('id', input.id)
      .select('*')
      .single();
    if (error || !data) {
      logger.error('money.transaction.update_failed', { code: error?.code });
      return { ok: false, error: 'No se pudo actualizar el movimiento.' };
    }
    return { ok: true, data };
  }

  const { data, error } = await client
    .from('transactions')
    .insert(payload)
    .select('*')
    .single();
  if (error || !data) {
    logger.error('money.transaction.insert_failed', { code: error?.code });
    return { ok: false, error: 'No se pudo guardar el movimiento.' };
  }
  return { ok: true, data };
}

export async function archiveTransaction(id: string): Promise<Result<true>> {
  const client = getBackendClient();
  const { error } = await client
    .from('transactions')
    .update({ archived_at: new Date().toISOString() })
    .eq('id', id);
  if (error) return { ok: false, error: 'No se pudo archivar el movimiento.' };
  return { ok: true, data: true };
}

export async function listAccounts(): Promise<Result<AccountRow[]>> {
  const client = getBackendClient();
  const { data, error } = await client
    .from('accounts')
    .select('*')
    .is('archived_at', null)
    .order('position', { ascending: true })
    .order('created_at', { ascending: true });
  if (error || !data) return { ok: false, error: 'No se pudieron cargar las cuentas.' };
  return { ok: true, data };
}

export async function saveAccount(input: {
  id?: string;
  name: string;
  kind: AccountKind;
  currency: CurrencyCode;
  track_balance: boolean;
  opening_balance: number;
  position?: number;
}): Promise<Result<AccountRow>> {
  const client = getBackendClient();
  if (input.id) {
    const { data, error } = await client
      .from('accounts')
      .update({
        name: input.name.trim(),
        kind: input.kind,
        currency: input.currency,
        track_balance: input.track_balance,
        opening_balance: input.opening_balance,
      })
      .eq('id', input.id)
      .select('*')
      .single();
    if (error || !data) return { ok: false, error: 'No se pudo actualizar la cuenta.' };
    return { ok: true, data };
  }

  const { data, error } = await client
    .from('accounts')
    .insert({
      name: input.name.trim(),
      kind: input.kind,
      currency: input.currency,
      track_balance: input.track_balance,
      opening_balance: input.opening_balance,
      position: input.position ?? 0,
    })
    .select('*')
    .single();
  if (error || !data) return { ok: false, error: 'No se pudo crear la cuenta.' };
  return { ok: true, data };
}

export async function adjustAccountBalance(
  account: {
    id: string;
    name: string;
    kind: AccountKind;
    currency: CurrencyCode;
    opening_balance: number;
    live_balance: number | null;
  },
  targetBalance: number,
): Promise<Result<AccountRow>> {
  let newOpening: number;
  try {
    const currentOpeningCents = parseDecimalToCents(Number(account.opening_balance));
    const currentLiveCents = parseDecimalToCents(
      Number(account.live_balance ?? account.opening_balance),
    );
    const targetCents = parseDecimalToCents(targetBalance);
    newOpening = Number(
      centsToDecimalString(
        computeAdjustedOpeningBalanceCents(currentOpeningCents, currentLiveCents, targetCents),
      ),
    );
  } catch {
    return { ok: false, error: 'Ingresa un saldo válido (máximo 2 decimales).' };
  }

  return saveAccount({
    id: account.id,
    name: account.name,
    kind: account.kind,
    currency: account.currency,
    track_balance: true,
    opening_balance: newOpening,
  });
}

export async function archiveAccount(id: string): Promise<Result<true>> {
  const client = getBackendClient();
  const { error } = await client
    .from('accounts')
    .update({ archived_at: new Date().toISOString() })
    .eq('id', id);
  if (error) return { ok: false, error: 'No se pudo archivar la cuenta.' };
  return { ok: true, data: true };
}

export async function listMoneyCategories(): Promise<Result<MoneyCategoryRow[]>> {
  const client = getBackendClient();
  const { data, error } = await client
    .from('money_categories')
    .select('*')
    .is('archived_at', null)
    .order('kind', { ascending: true })
    .order('position', { ascending: true });
  if (error || !data) return { ok: false, error: 'No se pudieron cargar las categorías.' };
  return { ok: true, data };
}

export async function upsertBudget(input: {
  category_id: string;
  period: BudgetPeriod;
  amount_bob: number;
}): Promise<Result<BudgetRow>> {
  const client = getBackendClient();
  const existing = await client
    .from('budgets')
    .select('id')
    .eq('category_id', input.category_id)
    .eq('period', input.period)
    .is('archived_at', null)
    .maybeSingle();

  if (existing.data?.id) {
    const { data, error } = await client
      .from('budgets')
      .update({ amount_bob: input.amount_bob })
      .eq('id', existing.data.id)
      .select('*')
      .single();
    if (error || !data) return { ok: false, error: 'No se pudo actualizar el presupuesto.' };
    return { ok: true, data };
  }

  const { data, error } = await client
    .from('budgets')
    .insert({
      category_id: input.category_id,
      period: input.period,
      amount_bob: input.amount_bob,
      starts_on: getLocalDateString(new Date(), DEFAULT_TIMEZONE),
    })
    .select('*')
    .single();
  if (error || !data) return { ok: false, error: 'No se pudo crear el presupuesto.' };
  return { ok: true, data };
}

export async function archiveBudget(id: string): Promise<Result<true>> {
  const client = getBackendClient();
  const { error } = await client
    .from('budgets')
    .update({ archived_at: new Date().toISOString() })
    .eq('id', id);
  if (error) return { ok: false, error: 'No se pudo eliminar el presupuesto.' };
  return { ok: true, data: true };
}

export async function listSubscriptions(): Promise<Result<SubscriptionRow[]>> {
  const client = getBackendClient();
  const { data, error } = await client
    .from('subscriptions')
    .select('*')
    .is('archived_at', null)
    .order('is_active', { ascending: false })
    .order('next_charge_on', { ascending: true });
  if (error || !data) return { ok: false, error: 'No se pudieron cargar las suscripciones.' };
  return { ok: true, data };
}

async function cancelReminderById(reminderId: string | null): Promise<void> {
  if (!reminderId) return;
  const client = getBackendClient();
  const remRes = await client.from('reminders').select('*').eq('id', reminderId).maybeSingle();
  if (remRes.data) {
    await deleteReminder(remRes.data);
  }
}

export async function saveSubscription(
  input: {
    id?: string;
    name: string;
    amount: number;
    currency: CurrencyCode;
    cycle: SubscriptionCycle;
    next_charge_on: string;
    category_id?: string | null;
    account_id?: string | null;
    remind_days_before: number;
    is_active: boolean;
    notes: string;
  },
  timezone: string = DEFAULT_TIMEZONE,
): Promise<Result<SubscriptionRow>> {
  const client = getBackendClient();
  const today = getLocalDateString(new Date(), timezone);

  let oldReminderId: string | null = null;
  if (input.id) {
    const prev = await client
      .from('subscriptions')
      .select('reminder_id')
      .eq('id', input.id)
      .maybeSingle();
    oldReminderId = prev.data?.reminder_id ?? null;
  }

  let saved: SubscriptionRow | null = null;
  if (input.id) {
    const { data, error } = await client
      .from('subscriptions')
      .update({
        name: input.name.trim(),
        amount: input.amount,
        currency: input.currency,
        cycle: input.cycle,
        next_charge_on: input.next_charge_on,
        category_id: input.category_id ?? null,
        account_id: input.account_id ?? null,
        remind_days_before: input.remind_days_before,
        is_active: input.is_active,
        notes: input.notes.trim(),
      })
      .eq('id', input.id)
      .select('*')
      .single();
    if (error || !data) return { ok: false, error: 'No se pudo actualizar la suscripción.' };
    saved = data;
  } else {
    const { data, error } = await client
      .from('subscriptions')
      .insert({
        name: input.name.trim(),
        amount: input.amount,
        currency: input.currency,
        cycle: input.cycle,
        next_charge_on: input.next_charge_on,
        category_id: input.category_id ?? null,
        account_id: input.account_id ?? null,
        remind_days_before: input.remind_days_before,
        is_active: input.is_active,
        notes: input.notes.trim(),
      })
      .select('*')
      .single();
    if (error || !data) return { ok: false, error: 'No se pudo crear la suscripción.' };
    saved = data;
  }

  // Schedule or replace Web Push reminder
  if (oldReminderId) {
    await cancelReminderById(oldReminderId);
  }

  let warning: string | undefined;
  let newReminderId: string | null = null;
  const remindDate = computeSubscriptionReminderDate(saved.next_charge_on, saved.remind_days_before);

  if (saved.is_active && remindDate >= today) {
    const remRes = await createReminder(
      {
        title: `Cobro próximo: ${saved.name}`,
        body: `${formatAmountInCurrency(Number(saved.amount), saved.currency)} el ${saved.next_charge_on}`,
        mode: 'once',
        localDate: remindDate,
        localTime: '09:00',
        weekdays: [],
        targetUrl: '/dinero?tab=presupuestos',
        sourceType: 'subscription',
        sourceId: saved.id,
      },
      timezone,
    );
    if (remRes.ok) {
      newReminderId = remRes.data.id;
      warning = remRes.warning;
    } else {
      warning = remRes.error;
    }
  }

  const updRes = await client
    .from('subscriptions')
    .update({ reminder_id: newReminderId })
    .eq('id', saved.id)
    .select('*')
    .single();

  return {
    ok: true,
    data: updRes.data ?? saved,
    warning,
  };
}

export async function recordSubscriptionCharge(
  sub: SubscriptionRow,
  usdBobRate: number,
  timezone: string = DEFAULT_TIMEZONE,
): Promise<Result<SubscriptionRow>> {
  const today = getLocalDateString(new Date(), timezone);
  const txRes = await saveTransaction({
    kind: 'expense',
    amount: Number(sub.amount),
    currency: sub.currency,
    exchange_rate: sub.currency === 'USD' ? usdBobRate : 1,
    account_id: sub.account_id,
    category_id: sub.category_id,
    subscription_id: sub.id,
    local_date: today,
    description: `Suscripción: ${sub.name}`,
    merchant: sub.name,
    notes: '',
  });
  if (!txRes.ok) return { ok: false, error: txRes.error };

  const nextDate = advanceSubscriptionChargeDate(sub.next_charge_on, sub.cycle);
  return saveSubscription(
    {
      id: sub.id,
      name: sub.name,
      amount: Number(sub.amount),
      currency: sub.currency,
      cycle: sub.cycle,
      next_charge_on: nextDate,
      category_id: sub.category_id,
      account_id: sub.account_id,
      remind_days_before: sub.remind_days_before,
      is_active: sub.is_active,
      notes: sub.notes,
    },
    timezone,
  );
}

export async function archiveSubscription(sub: SubscriptionRow): Promise<Result<true>> {
  if (sub.reminder_id) {
    await cancelReminderById(sub.reminder_id);
  }
  const client = getBackendClient();
  const { error } = await client
    .from('subscriptions')
    .update({ archived_at: new Date().toISOString(), is_active: false, reminder_id: null })
    .eq('id', sub.id);
  if (error) return { ok: false, error: 'No se pudo eliminar la suscripción.' };
  return { ok: true, data: true };
}

export async function listCooldowns(): Promise<Result<PurchaseCooldownRow[]>> {
  const client = getBackendClient();
  const { data, error } = await client
    .from('purchase_cooldowns')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error || !data) return { ok: false, error: 'No se pudieron cargar las compras en espera.' };
  return { ok: true, data };
}

export async function createCooldown(
  input: {
    item_name: string;
    est_amount_bob: number;
    reason: string;
    category_id?: string | null;
  },
  timezone: string = DEFAULT_TIMEZONE,
): Promise<Result<PurchaseCooldownRow>> {
  const schedule = computeCooldownUnlockSchedule(new Date(), 48, timezone);

  const remRes = await createReminder(
    {
      title: `Regla 48 h lista: ${input.item_name.trim()}`,
      body: `¿Todavía necesitas comprar esto por Bs ${input.est_amount_bob.toFixed(2)}?`,
      mode: 'once',
      localDate: schedule.localDate,
      localTime: schedule.localTime,
      weekdays: [],
      targetUrl: '/dinero?tab=regla48',
      sourceType: 'cooldown',
    },
    timezone,
  );

  const client = getBackendClient();
  const { data, error } = await client
    .from('purchase_cooldowns')
    .insert({
      item_name: input.item_name.trim(),
      est_amount_bob: input.est_amount_bob,
      reason: input.reason.trim(),
      category_id: input.category_id ?? null,
      unlocks_at: schedule.unlocksAtIso,
      reminder_id: remRes.ok ? remRes.data.id : null,
      decision: 'waiting',
    })
    .select('*')
    .single();

  if (error || !data) {
    if (remRes.ok) await deleteReminder(remRes.data);
    return { ok: false, error: 'No se pudo guardar en Regla 48 h.' };
  }

  return {
    ok: true,
    data,
    warning: remRes.ok ? remRes.warning : remRes.error,
  };
}

export async function decideCooldown(
  item: PurchaseCooldownRow,
  decision: 'skipped' | 'bought',
  options?: { recordExpense?: boolean; accountId?: string | null; timezone?: string },
): Promise<Result<PurchaseCooldownRow>> {
  if (item.reminder_id) {
    await cancelReminderById(item.reminder_id);
  }

  let transactionId: string | null = item.transaction_id;
  if (decision === 'bought' && options?.recordExpense) {
    const today = getLocalDateString(new Date(), options.timezone ?? DEFAULT_TIMEZONE);
    const txRes = await saveTransaction({
      kind: 'expense',
      amount: Number(item.est_amount_bob),
      currency: 'BOB',
      exchange_rate: 1,
      account_id: options.accountId ?? null,
      category_id: item.category_id,
      local_date: today,
      description: item.item_name,
      merchant: '',
      notes: item.reason ? `Decidido tras Regla 48 h. Razón inicial: ${item.reason}` : 'Decidido tras Regla 48 h.',
    });
    if (txRes.ok) {
      transactionId = txRes.data.id;
    } else {
      return { ok: false, error: txRes.error };
    }
  }

  const client = getBackendClient();
  const { data, error } = await client
    .from('purchase_cooldowns')
    .update({
      decision,
      decided_at: new Date().toISOString(),
      reminder_id: null,
      transaction_id: transactionId,
    })
    .eq('id', item.id)
    .select('*')
    .single();

  if (error || !data) return { ok: false, error: 'No se pudo registrar la decisión.' };
  return { ok: true, data };
}

export async function deleteCooldown(item: PurchaseCooldownRow): Promise<Result<true>> {
  if (item.reminder_id) {
    await cancelReminderById(item.reminder_id);
  }
  const client = getBackendClient();
  const { error } = await client.from('purchase_cooldowns').delete().eq('id', item.id);
  if (error) return { ok: false, error: 'No se pudo eliminar el registro.' };
  return { ok: true, data: true };
}

export async function updateCooldown(
  id: string,
  input: {
    item_name: string;
    est_amount_bob: number;
    reason: string;
    category_id?: string | null;
  },
): Promise<Result<PurchaseCooldownRow>> {
  const client = getBackendClient();
  const { data, error } = await client
    .from('purchase_cooldowns')
    .update({
      item_name: input.item_name.trim(),
      est_amount_bob: input.est_amount_bob,
      reason: input.reason.trim(),
      category_id: input.category_id ?? null,
    })
    .eq('id', id)
    .select('*')
    .single();
  if (error || !data) return { ok: false, error: 'No se pudo actualizar el registro.' };
  return { ok: true, data };
}

export async function listVentures(): Promise<Result<VentureRow[]>> {
  const client = getBackendClient();
  const { data, error } = await client
    .from('ventures')
    .select('*')
    .is('archived_at', null)
    .order('created_at', { ascending: true });
  if (error || !data) return { ok: false, error: 'No se pudieron cargar los proyectos.' };
  return { ok: true, data };
}

export async function listAvailableBoards(): Promise<Result<BoardRow[]>> {
  const client = getBackendClient();
  const { data, error } = await client
    .from('boards')
    .select('*')
    .is('archived_at', null)
    .order('position', { ascending: true });
  if (error || !data) return { ok: false, error: 'No se pudieron cargar los tableros.' };
  return { ok: true, data };
}

export async function saveVenture(input: {
  id?: string;
  name: string;
  stage: VentureStage;
  description: string;
  board_id?: string | null;
}): Promise<Result<VentureRow>> {
  const client = getBackendClient();
  if (input.id) {
    const { data, error } = await client
      .from('ventures')
      .update({
        name: input.name.trim(),
        stage: input.stage,
        description: input.description.trim(),
        board_id: input.board_id ?? null,
      })
      .eq('id', input.id)
      .select('*')
      .single();
    if (error || !data) return { ok: false, error: 'No se pudo actualizar el proyecto.' };
    return { ok: true, data };
  }

  const { data, error } = await client
    .from('ventures')
    .insert({
      name: input.name.trim(),
      stage: input.stage,
      description: input.description.trim(),
      board_id: input.board_id ?? null,
    })
    .select('*')
    .single();
  if (error || !data) return { ok: false, error: 'No se pudo crear el proyecto.' };
  return { ok: true, data };
}

export async function archiveVenture(id: string): Promise<Result<true>> {
  const client = getBackendClient();
  const { error } = await client
    .from('ventures')
    .update({ archived_at: new Date().toISOString() })
    .eq('id', id);
  if (error) return { ok: false, error: 'No se pudo archivar el proyecto.' };
  return { ok: true, data: true };
}
