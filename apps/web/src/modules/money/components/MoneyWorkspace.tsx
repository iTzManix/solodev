'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import dynamic from 'next/dynamic';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  BarChart3,
  Check,
  Clock,
  List,
  PiggyBank,
  Plus,
  Repeat,
  ShieldCheck,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { DEFAULT_TIMEZONE, getLocalDateString } from '@/shared/lib/date';
import { getCachedView, invalidateViewCache, setCachedView } from '@/shared/lib/view-cache';
import {
  ACCOUNT_KIND_LABELS,
  BUDGET_PERIOD_LABELS,
  formatAmountBob,
  formatAmountInCurrency,
  formatRemainingCooldown,
  SUBSCRIPTION_CYCLE_LABELS,
  TRANSACTION_KIND_LABELS,
} from '@/modules/money/lib/calculations';
import { ACCOUNT_KINDS, BUDGET_PERIODS, CURRENCY_CODES } from '@/modules/money/schemas';
import {
  adjustAccountBalance,
  archiveAccount,
  archiveBudget,
  archiveSubscription,
  archiveTransaction,
  createCooldown,
  decideCooldown,
  deleteCooldown,
  ensureMoneyBootstrap,
  fetchMoneyOverview,
  listAvailableBoards,
  listCooldowns,
  listSubscriptions,
  listTransactions,
  recordSubscriptionCharge,
  saveAccount,
  saveSubscription,
  saveTransaction,
  updateCooldown,
  upsertBudget,
} from '@/modules/money/services/money-service';
import type {
  AccountKind,
  AccountRow,
  AccountWithBalance,
  BoardRow,
  BudgetPeriod,
  CurrencyCode,
  MoneyCategoryRow,
  MoneyOverviewPayload,
  PurchaseCooldownRow,
  SubscriptionCycle,
  SubscriptionRow,
  TransactionKind,
  TransactionRow,
  VentureRow,
} from '@/modules/money/types';
import { TransactionSheet } from '@/modules/money/components/TransactionSheet';
import { CooldownSheet } from '@/modules/money/components/CooldownSheet';
import { SubscriptionSheet } from '@/modules/money/components/SubscriptionSheet';
import { VenturesPanel } from '@/modules/money/components/VenturesPanel';
import { WalletsSection } from '@/modules/money/components/WalletsSection';
import { WalletSheet } from '@/modules/money/components/WalletSheet';
import { AdjustBalanceSheet } from '@/modules/money/components/AdjustBalanceSheet';
import { Button, IconButton } from '@/shared/ui/Button';
import { Card, CardHeader } from '@/shared/ui/Card';
import { EmptyState } from '@/shared/ui/EmptyState';
import { Field, Input, Select } from '@/shared/ui/Input';
import { Skeleton } from '@/shared/ui/Skeleton';
import { useToast } from '@/shared/ui/Toast';

const MoneyChartsPanel = dynamic(
  () =>
    import('@/modules/money/components/MoneyChartsPanel').then(
      (mod) => mod.MoneyChartsPanel,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Skeleton variant="chart" className="h-[310px]" />
        <Skeleton variant="chart" className="h-[310px]" />
      </div>
    ),
  },
);

type MoneyTab = 'resumen' | 'movimientos' | 'presupuestos' | 'regla48' | 'graficas';

type MoneyCachePayload = {
  overview: MoneyOverviewPayload | null;
  accounts: AccountRow[];
  categories: MoneyCategoryRow[];
  transactions: TransactionRow[];
  hasMoreTx: boolean;
  subscriptions: SubscriptionRow[];
  cooldowns: PurchaseCooldownRow[];
  boards: BoardRow[];
};

const PAGE_SIZE = 40;

function normalizeMoneyTab(raw?: string | null): MoneyTab {
  if (raw === 'movimientos' || raw === 'presupuestos' || raw === 'regla48' || raw === 'graficas') {
    return raw;
  }
  return 'resumen';
}

export function MoneyWorkspace({
  initialTab,
  initialAction,
  prefillAmount = '',
  prefillDesc = '',
}: {
  initialTab?: string;
  initialAction?: string;
  prefillAmount?: string;
  prefillDesc?: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const todayLocal = getLocalDateString(new Date(), DEFAULT_TIMEZONE);
  const cacheKey = `money:${todayLocal}`;
  const cached = getCachedView<MoneyCachePayload>(cacheKey);

  const urlTab = searchParams.get('tab') ?? initialTab;
  const urlAction = searchParams.get('new') ?? initialAction;
  const urlAmount = searchParams.get('amount') ?? prefillAmount;
  const urlDesc = searchParams.get('desc') ?? prefillDesc;

  const [tab, setTab] = useState<MoneyTab>(() => normalizeMoneyTab(urlTab));
  const [loading, setLoading] = useState(() => !cached);
  const [overview, setOverview] = useState<MoneyOverviewPayload | null>(() => cached?.overview ?? null);
  const [accounts, setAccounts] = useState<AccountRow[]>(() => cached?.accounts ?? []);
  const [categories, setCategories] = useState<MoneyCategoryRow[]>(() => cached?.categories ?? []);
  const [transactions, setTransactions] = useState<TransactionRow[]>(() => cached?.transactions ?? []);
  const [hasMoreTx, setHasMoreTx] = useState(() => cached?.hasMoreTx ?? false);
  const [subscriptions, setSubscriptions] = useState<SubscriptionRow[]>(() => cached?.subscriptions ?? []);
  const [cooldowns, setCooldowns] = useState<PurchaseCooldownRow[]>(() => cached?.cooldowns ?? []);
  const [boards, setBoards] = useState<BoardRow[]>(() => cached?.boards ?? []);

  // Filters for Movimientos
  const [filterKind, setFilterKind] = useState<TransactionKind | 'all'>('all');
  const [filterCat, setFilterCat] = useState('');
  const [filterAcc, setFilterAcc] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  // Sheets
  const [txOpen, setTxOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<TransactionRow | null>(null);
  const [txDefaultKind, setTxDefaultKind] = useState<TransactionKind>('expense');
  const [txDefaultAmount, setTxDefaultAmount] = useState('');
  const [txDefaultDesc, setTxDefaultDesc] = useState('');
  const [txDefaultVentureId, setTxDefaultVentureId] = useState('');
  const [txDefaultAccountId, setTxDefaultAccountId] = useState('');
  const [txKey, setTxKey] = useState(0);
  const [savingTx, setSavingTx] = useState(false);

  const [cooldownOpen, setCooldownOpen] = useState(false);
  const [editingCooldown, setEditingCooldown] = useState<PurchaseCooldownRow | null>(null);
  const [savingCooldown, setSavingCooldown] = useState(false);

  const [subOpen, setSubOpen] = useState(false);
  const [editingSub, setEditingSub] = useState<SubscriptionRow | null>(null);
  const [subKey, setSubKey] = useState(0);
  const [savingSub, setSavingSub] = useState(false);

  const [walletSheetOpen, setWalletSheetOpen] = useState(false);
  const [editingWallet, setEditingWallet] = useState<AccountRow | null>(null);
  const [walletSheetKey, setWalletSheetKey] = useState(0);
  const [savingWallet, setSavingWallet] = useState(false);

  const [adjustingWallet, setAdjustingWallet] = useState<AccountWithBalance | null>(null);
  const [adjustKey, setAdjustKey] = useState(0);
  const [savingAdjust, setSavingAdjust] = useState(false);

  const handledSearchRef = useRef<string | null>(null);

  const stripActionParams = (targetTab: MoneyTab = tab) => {
    const cleanUrl = targetTab === 'resumen' ? '/dinero' : `/dinero?tab=${targetTab}`;
    router.replace(cleanUrl, { scroll: false });
  };

  useEffect(() => {
    const nextTab = normalizeMoneyTab(urlTab);
    if (!urlAction) return;
    const signature = `${urlAction}:${urlAmount}:${urlDesc}:${urlTab ?? ''}`;
    if (handledSearchRef.current === signature) return;
    handledSearchRef.current = signature;

    const raf = window.requestAnimationFrame(() => {
      setTab(nextTab);
      if (urlAction === 'expense' || urlAction === 'income' || urlAction === 'transfer') {
        setEditingTx(null);
        setTxDefaultKind(urlAction);
        setTxDefaultAmount(urlAmount);
        setTxDefaultDesc(urlDesc);
        setTxDefaultVentureId('');
        setTxDefaultAccountId('');
        setTxKey((k) => k + 1);
        setTxOpen(true);
      } else if (urlAction === 'cooldown') {
        setEditingCooldown(null);
        setCooldownOpen(true);
      }
      const cleanUrl = nextTab === 'resumen' ? '/dinero' : `/dinero?tab=${nextTab}`;
      router.replace(cleanUrl, { scroll: false });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [router, urlAction, urlAmount, urlDesc, urlTab]);

  // Inline budget & account forms
  const [budgetCatId, setBudgetCatId] = useState('');
  const [budgetPeriod, setBudgetPeriod] = useState<BudgetPeriod>('monthly');
  const [budgetAmount, setBudgetAmount] = useState('');
  const [savingBudget, setSavingBudget] = useState(false);

  const [accName, setAccName] = useState('');
  const [accKind, setAccKind] = useState<AccountKind>('bank');
  const [accCurrency, setAccCurrency] = useState<CurrencyCode>('BOB');
  const [accTrack, setAccTrack] = useState(true);
  const [accOpening, setAccOpening] = useState('0');
  const [savingAcc, setSavingAcc] = useState(false);

  const [nowMs, setNowMs] = useState(0);

  const loadAll = async () => {
    const [bootRes, ovRes, txRes, subRes, cdRes, boardRes] = await Promise.all([
      ensureMoneyBootstrap(),
      fetchMoneyOverview(todayLocal),
      listTransactions({
        kind: filterKind,
        categoryId: filterCat || undefined,
        accountId: filterAcc || undefined,
        search: searchTerm || undefined,
        limit: PAGE_SIZE,
        offset: 0,
      }),
      listSubscriptions(),
      listCooldowns(),
      listAvailableBoards(),
    ]);

    if (bootRes.ok) {
      setAccounts(bootRes.data.accounts);
      setCategories(bootRes.data.categories);
      setCachedView('money:bootstrap', bootRes.data);
    }
    if (ovRes.ok) setOverview(ovRes.data);
    if (txRes.ok) {
      setTransactions(txRes.data);
      setHasMoreTx(txRes.data.length === PAGE_SIZE);
    }
    if (subRes.ok) setSubscriptions(subRes.data);
    if (cdRes.ok) setCooldowns(cdRes.data);
    if (boardRes.ok) setBoards(boardRes.data);
    if (bootRes.ok && ovRes.ok) {
      setCachedView<MoneyCachePayload>(cacheKey, {
        overview: ovRes.data,
        accounts: bootRes.data.accounts,
        categories: bootRes.data.categories,
        transactions: txRes.ok ? txRes.data : transactions,
        hasMoreTx: txRes.ok ? txRes.data.length === PAGE_SIZE : hasMoreTx,
        subscriptions: subRes.ok ? subRes.data : subscriptions,
        cooldowns: cdRes.ok ? cdRes.data : cooldowns,
        boards: boardRes.ok ? boardRes.data : boards,
      });
    }
    invalidateViewCache('hoy:');
    setNowMs(new Date().getTime());
    setLoading(false);
  };

  useEffect(() => {
    let active = true;
    void Promise.all([
      ensureMoneyBootstrap(),
      fetchMoneyOverview(todayLocal),
      listTransactions({ limit: PAGE_SIZE, offset: 0 }),
      listSubscriptions(),
      listCooldowns(),
      listAvailableBoards(),
    ]).then(([bootRes, ovRes, txRes, subRes, cdRes, boardRes]) => {
      if (!active) return;
      if (bootRes.ok) {
        setAccounts(bootRes.data.accounts);
        setCategories(bootRes.data.categories);
        setCachedView('money:bootstrap', bootRes.data);
      }
      if (ovRes.ok) setOverview(ovRes.data);
      if (txRes.ok) {
        setTransactions(txRes.data);
        setHasMoreTx(txRes.data.length === PAGE_SIZE);
      }
      if (subRes.ok) setSubscriptions(subRes.data);
      if (cdRes.ok) setCooldowns(cdRes.data);
      if (boardRes.ok) setBoards(boardRes.data);
      if (bootRes.ok && ovRes.ok) {
        setCachedView<MoneyCachePayload>(`money:${todayLocal}`, {
          overview: ovRes.data,
          accounts: bootRes.data.accounts,
          categories: bootRes.data.categories,
          transactions: txRes.ok ? txRes.data : [],
          hasMoreTx: txRes.ok ? txRes.data.length === PAGE_SIZE : false,
          subscriptions: subRes.ok ? subRes.data : [],
          cooldowns: cdRes.ok ? cdRes.data : [],
          boards: boardRes.ok ? boardRes.data : [],
        });
      }
      setNowMs(new Date().getTime());
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [todayLocal]);

  const applyTxFilters = async (next?: {
    kind?: TransactionKind | 'all';
    categoryId?: string;
    accountId?: string;
    search?: string;
    append?: boolean;
  }) => {
    const kind = next?.kind ?? filterKind;
    const categoryId = next?.categoryId ?? filterCat;
    const accountId = next?.accountId ?? filterAcc;
    const search = next?.search ?? searchTerm;
    const offset = next?.append ? transactions.length : 0;

    const res = await listTransactions({
      kind,
      categoryId: categoryId || undefined,
      accountId: accountId || undefined,
      search: search || undefined,
      limit: PAGE_SIZE,
      offset,
    });
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    setTransactions((prev) => (next?.append ? [...prev, ...res.data] : res.data));
    setHasMoreTx(res.data.length === PAGE_SIZE);
  };

  const openNewTransaction = (opts?: {
    kind?: TransactionKind;
    ventureId?: string;
    accountId?: string;
  }) => {
    setEditingTx(null);
    setTxDefaultKind(opts?.kind ?? 'expense');
    setTxDefaultAmount('');
    setTxDefaultDesc('');
    setTxDefaultVentureId(opts?.ventureId ?? '');
    setTxDefaultAccountId(opts?.accountId ?? '');
    setTxKey((k) => k + 1);
    setTxOpen(true);
  };

  const openEditTransaction = (tx: TransactionRow) => {
    setEditingTx(tx);
    setTxDefaultKind(tx.kind);
    setTxKey((k) => k + 1);
    setTxOpen(true);
  };

  const handleSaveTx = async (input: {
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
  }) => {
    setSavingTx(true);
    const res = await saveTransaction(input);
    setSavingTx(false);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    setTxOpen(false);
    setEditingTx(null);
    stripActionParams();
    toast(input.id ? 'Movimiento actualizado' : 'Movimiento guardado', 'success');
    await loadAll();
  };

  const handleArchiveTx = async (id: string) => {
    const res = await archiveTransaction(id);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    setTxOpen(false);
    setEditingTx(null);
    toast('Movimiento archivado', 'success');
    await loadAll();
  };

  const handleSaveCooldown = async (input: {
    item_name: string;
    est_amount_bob: number;
    reason: string;
    category_id?: string | null;
  }) => {
    setSavingCooldown(true);
    const res = await createCooldown(input, DEFAULT_TIMEZONE);
    setSavingCooldown(false);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    setCooldownOpen(false);
    toast(
      res.warning
        ? `En espera 48 h (aviso: ${res.warning})`
        : 'Compra en espera 48 h con aviso Web Push',
      res.warning ? 'warning' : 'success',
    );
    await loadAll();
  };

  const handleDecideCooldown = async (
    item: PurchaseCooldownRow,
    decision: 'skipped' | 'bought',
  ) => {
    const res = await decideCooldown(item, decision, {
      recordExpense: decision === 'bought',
      accountId: accounts[0]?.id ?? null,
      timezone: DEFAULT_TIMEZONE,
    });
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    toast(
      decision === 'skipped'
        ? `Ahorraste ${formatAmountBob(Number(item.est_amount_bob))}`
        : 'Compra registrada como gasto',
      'success',
    );
    await loadAll();
  };

  const handleUpdateCooldown = async (
    id: string,
    input: {
      item_name: string;
      est_amount_bob: number;
      reason: string;
      category_id?: string | null;
    },
  ) => {
    setSavingCooldown(true);
    const res = await updateCooldown(id, input);
    setSavingCooldown(false);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    setCooldownOpen(false);
    setEditingCooldown(null);
    toast('Registro actualizado', 'success');
    await loadAll();
  };

  const handleDeleteCooldown = async (item: PurchaseCooldownRow) => {
    const res = await deleteCooldown(item);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    setCooldownOpen(false);
    setEditingCooldown(null);
    toast('Registro eliminado', 'success');
    await loadAll();
  };

  const openNewWallet = () => {
    setEditingWallet(null);
    setWalletSheetKey((k) => k + 1);
    setWalletSheetOpen(true);
  };

  const openEditWallet = (acc: AccountRow) => {
    setEditingWallet(acc);
    setWalletSheetKey((k) => k + 1);
    setWalletSheetOpen(true);
  };

  const openAdjustWallet = (wallet: AccountWithBalance) => {
    setAdjustingWallet(wallet);
    setAdjustKey((k) => k + 1);
  };

  const handleSaveWallet = async (input: {
    id?: string;
    name: string;
    kind: AccountKind;
    currency: CurrencyCode;
    track_balance: boolean;
    opening_balance: number;
  }) => {
    setSavingWallet(true);
    const res = await saveAccount({
      ...input,
      position: input.id ? undefined : accounts.length,
    });
    setSavingWallet(false);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    setWalletSheetOpen(false);
    setEditingWallet(null);
    toast(input.id ? 'Billetera actualizada' : 'Billetera creada', 'success');
    await loadAll();
  };

  const handleConfirmAdjustBalance = async (
    wallet: AccountWithBalance,
    targetBalance: number,
  ) => {
    setSavingAdjust(true);
    const res = await adjustAccountBalance(wallet, targetBalance);
    setSavingAdjust(false);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    setAdjustingWallet(null);
    toast(`Saldo de ${wallet.name} ajustado`, 'success');
    await loadAll();
  };

  const handleSaveSub = async (input: {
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
  }) => {
    setSavingSub(true);
    const res = await saveSubscription(input, DEFAULT_TIMEZONE);
    setSavingSub(false);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    setSubOpen(false);
    setEditingSub(null);
    toast(
      res.warning ? `Suscripción guardada (${res.warning})` : 'Suscripción guardada',
      res.warning ? 'warning' : 'success',
    );
    await loadAll();
  };

  const handleRecordSubCharge = async (sub: SubscriptionRow) => {
    const res = await recordSubscriptionCharge(
      sub,
      overview?.default_usd_bob_rate ?? 6.96,
      DEFAULT_TIMEZONE,
    );
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    toast(`Cobro registrado · próximo: ${res.data.next_charge_on}`, 'success');
    await loadAll();
  };

  const handleArchiveSub = async (sub: SubscriptionRow) => {
    const res = await archiveSubscription(sub);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    setSubOpen(false);
    setEditingSub(null);
    toast('Suscripción eliminada', 'success');
    await loadAll();
  };

  const handleSaveBudget = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const amountNum = Number.parseFloat(budgetAmount.replace(',', '.'));
    if (!budgetCatId || !Number.isFinite(amountNum) || amountNum <= 0) {
      toast('Elige una categoría y un monto mayor a 0.', 'danger');
      return;
    }
    setSavingBudget(true);
    const res = await upsertBudget({
      category_id: budgetCatId,
      period: budgetPeriod,
      amount_bob: amountNum,
    });
    setSavingBudget(false);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    setBudgetAmount('');
    toast('Presupuesto guardado', 'success');
    await loadAll();
  };

  const handleSaveAccount = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!accName.trim()) return;
    setSavingAcc(true);
    const res = await saveAccount({
      name: accName,
      kind: accKind,
      currency: accCurrency,
      track_balance: accTrack,
      opening_balance: Number.parseFloat(accOpening.replace(',', '.')) || 0,
      position: accounts.length,
    });
    setSavingAcc(false);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    setAccName('');
    setAccOpening('0');
    setAccTrack(true);
    toast('Billetera agregada', 'success');
    await loadAll();
  };

  const handleToggleAccountTrack = async (acc: AccountRow) => {
    const res = await saveAccount({
      id: acc.id,
      name: acc.name,
      kind: acc.kind,
      currency: acc.currency,
      track_balance: !acc.track_balance,
      opening_balance: Number(acc.opening_balance),
    });
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    toast(
      !acc.track_balance ? 'Saldo vivo activado' : 'Saldo vivo desactivado',
      'success',
    );
    await loadAll();
  };

  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const accountMap = new Map(accounts.map((a) => [a.id, a]));
  const expenseCategories = categories.filter((c) => c.kind === 'expense');

  const venturesForSelect: VentureRow[] = (overview?.venture_summary ?? []).map((v) => ({
    id: v.id,
    owner_id: '',
    name: v.name,
    stage: v.stage,
    description: v.description,
    board_id: v.board_id,
    created_at: '',
    updated_at: '',
    archived_at: null,
  }));

  const waitingCooldowns = cooldowns.filter((c) => c.decision === 'waiting');
  const decidedCooldowns = cooldowns.filter((c) => c.decision !== 'waiting');
  const alertBudgets = (overview?.budget_progress ?? []).filter((b) => b.status !== 'ok');

  if (loading) {
    return (
      <div className="flex flex-col gap-5">
        <Skeleton className="h-8 w-56" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Skeleton variant="card" className="h-24" />
          <Skeleton variant="card" className="h-24" />
          <Skeleton variant="card" className="h-24" />
          <Skeleton variant="card" className="h-24" />
        </div>
        <Skeleton variant="card" className="h-64" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-3 border-b border-border-subtle pb-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="text-[22px] font-semibold tracking-tight text-text-primary">
              Dinero y Negocios
            </h1>
            <p className="text-[13px] text-text-secondary mt-0.5">
              BOB principal (+ USD a tasa base{' '}
              <span className="font-mono tabular-nums">
                {overview?.default_usd_bob_rate ?? 6.96}
              </span>
              ), presupuestos, suscripciones y Regla 48 h.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setCooldownOpen(true)}
              icon={<Clock className="size-3.5" strokeWidth={1.75} />}
            >
              Regla 48 h
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => openNewTransaction({ kind: 'expense' })}
              icon={<Plus className="size-3.5" strokeWidth={2} />}
            >
              Registrar
            </Button>
          </div>
        </div>

        <nav aria-label="Secciones de dinero" className="flex items-center gap-1 overflow-x-auto">
          {(
            [
              { id: 'resumen', label: 'Resumen', icon: Wallet },
              { id: 'movimientos', label: 'Movimientos', icon: List },
              { id: 'presupuestos', label: 'Presupuestos', icon: Repeat },
              {
                id: 'regla48',
                label:
                  (overview?.cooldown_summary.ready_count ?? 0) > 0
                    ? `Regla 48 h (${overview?.cooldown_summary.ready_count})`
                    : 'Regla 48 h',
                icon: ShieldCheck,
              },
              { id: 'graficas', label: 'Gráficas y Startup', icon: BarChart3 },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-sm px-3 min-h-[38px] md:min-h-[34px] text-[13px] font-medium whitespace-nowrap border transition-colors cursor-pointer',
                  active
                    ? 'bg-surface-2 text-text-primary border-border-default'
                    : 'bg-transparent text-text-secondary border-transparent hover:bg-surface-2 hover:text-text-primary',
                )}
              >
                <Icon className="size-3.5" strokeWidth={1.75} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* KPI Strip */}
      {overview ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Card className="p-3.5 md:p-4">
            <p className="text-[12px] text-text-secondary">Gasto hoy</p>
            <p className="text-[20px] font-semibold font-mono tabular-nums text-text-primary mt-0.5">
              {formatAmountBob(overview.today.expense_bob)}
            </p>
            <p className="text-[11px] text-text-muted">{overview.today.tx_count} mov.</p>
          </Card>

          <Card className="p-3.5 md:p-4">
            <p className="text-[12px] text-text-secondary">Esta semana</p>
            <p className="text-[20px] font-semibold font-mono tabular-nums text-text-primary mt-0.5">
              {formatAmountBob(overview.week.expense_bob)}
            </p>
            <p className="text-[11px] font-mono tabular-nums text-status-success">
              +{formatAmountBob(overview.week.income_bob)}
            </p>
          </Card>

          <Card className="p-3.5 md:p-4">
            <p className="text-[12px] text-text-secondary">Este mes (neto)</p>
            <p
              className={cn(
                'text-[20px] font-semibold font-mono tabular-nums mt-0.5',
                overview.month.net_bob >= 0 ? 'text-status-success' : 'text-status-danger',
              )}
            >
              {formatAmountBob(overview.month.net_bob)}
            </p>
            <p className="text-[11px] font-mono tabular-nums text-text-muted">
              Gasto: {formatAmountBob(overview.month.expense_bob)}
            </p>
          </Card>

          <Card className="p-3.5 md:p-4">
            <p className="text-[12px] text-text-secondary">Ahorro Regla 48 h</p>
            <p className="text-[20px] font-semibold font-mono tabular-nums text-status-success mt-0.5 inline-flex items-center gap-1.5">
              <PiggyBank className="size-4 shrink-0" strokeWidth={1.75} />
              {formatAmountBob(overview.cooldown_summary.saved_total_bob)}
            </p>
            <p className="text-[11px] text-text-muted">
              {overview.cooldown_summary.waiting_count} en espera
            </p>
          </Card>
        </div>
      ) : null}

      {/* RESUMEN */}
      {tab === 'resumen' && overview ? (
        <div className="flex flex-col gap-5">
          <WalletsSection
            wallets={overview.account_balances}
            defaultUsdBobRate={overview.default_usd_bob_rate ?? 6.96}
            onNewWallet={openNewWallet}
            onEditWallet={(wallet) => {
              const fullAcc = accounts.find((a) => a.id === wallet.id);
              if (fullAcc) openEditWallet(fullAcc);
            }}
            onAdjustWallet={openAdjustWallet}
            onQuickAction={(wallet, actionKind) =>
              openNewTransaction({ kind: actionKind, accountId: wallet.id })
            }
            onFilterByWallet={(wallet) => {
              setFilterAcc(wallet.id);
              setTab('movimientos');
              void applyTxFilters({ accountId: wallet.id });
            }}
            onOpenGlobalTransfer={() => openNewTransaction({ kind: 'transfer' })}
          />

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 flex flex-col gap-5">
              {alertBudgets.length > 0 ? (
                <div className="rounded-md border border-status-warning bg-status-warning-bg p-3.5 flex flex-col gap-1.5">
                  {alertBudgets.map((b) => (
                    <p key={b.id} className="text-[13px] text-status-warning flex items-center gap-2">
                      <AlertTriangle className="size-4 shrink-0" />
                      <span>
                        <strong>{b.category_name}</strong> ({BUDGET_PERIOD_LABELS[b.period]}):{' '}
                        {formatAmountBob(b.spent_bob)} / {formatAmountBob(b.amount_bob)} (
                        {Math.round(b.pct)}%)
                      </span>
                    </p>
                  ))}
                </div>
              ) : null}

              <Card>
                <CardHeader
                  title="Últimos movimientos"
                  action={
                    <button
                      type="button"
                      onClick={() => setTab('movimientos')}
                      className="text-[12px] text-text-secondary hover:text-text-primary cursor-pointer"
                    >
                      Ver todos
                    </button>
                  }
                />
                {transactions.length === 0 ? (
                  <EmptyState
                    icon={<Wallet className="size-5 text-text-muted" strokeWidth={1.75} />}
                    title="Sin movimientos todavía"
                    description="Registra un gasto o ingreso en menos de 10 segundos."
                    action={
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => openNewTransaction({ kind: 'expense' })}
                      >
                        Registrar primer gasto
                      </Button>
                    }
                  />
                ) : (
                  <ul className="divide-y divide-border-subtle">
                    {transactions.slice(0, 8).map((tx) => {
                      const cat = tx.category_id ? categoryMap.get(tx.category_id) : null;
                      const acc = tx.account_id ? accountMap.get(tx.account_id) : null;
                      const destAcc = tx.transfer_account_id
                        ? accountMap.get(tx.transfer_account_id)
                        : null;
                      const isCrossTransfer = Boolean(
                        tx.kind === 'transfer' &&
                          tx.transfer_amount != null &&
                          destAcc &&
                          destAcc.currency !== tx.currency,
                      );
                      const isCrossExpense = Boolean(
                        tx.kind !== 'transfer' && acc && acc.currency !== tx.currency,
                      );
                      return (
                        <li key={tx.id}>
                          <button
                            type="button"
                            onClick={() => openEditTransaction(tx)}
                            className="w-full flex items-center justify-between gap-3 py-2.5 px-2 -mx-2 rounded-sm hover:bg-surface-2 text-left cursor-pointer"
                          >
                            <div className="min-w-0">
                              <p className="text-[14px] text-text-primary truncate">
                                {tx.description || cat?.name || TRANSACTION_KIND_LABELS[tx.kind]}
                              </p>
                              <p className="text-[12px] text-text-muted tabular-nums truncate">
                                {tx.local_date}
                                {tx.kind === 'transfer'
                                  ? ` · ${acc?.name ?? 'Origen'} → ${destAcc?.name ?? 'Destino'}`
                                  : `${cat ? ` · ${cat.name}` : ''}${acc ? ` · ${acc.name}` : ''}`}
                              </p>
                            </div>
                            <div className="text-right shrink-0 font-mono tabular-nums">
                              {tx.kind === 'transfer' ? (
                                <>
                                  <p className="text-[13px] font-medium text-text-secondary">
                                    {isCrossTransfer && destAcc
                                      ? `${formatAmountInCurrency(Number(tx.amount), tx.currency)} → ${formatAmountInCurrency(Number(tx.transfer_amount), destAcc.currency)}`
                                      : formatAmountInCurrency(Number(tx.amount), tx.currency)}
                                  </p>
                                  {isCrossTransfer ? (
                                    <p className="text-[11px] text-text-muted">
                                      @ {Number(tx.exchange_rate)}
                                    </p>
                                  ) : null}
                                </>
                              ) : (
                                <>
                                  <p
                                    className={cn(
                                      'text-[13px] font-medium',
                                      tx.kind === 'income'
                                        ? 'text-status-success'
                                        : 'text-text-primary',
                                    )}
                                  >
                                    {tx.kind === 'income' ? '+' : '-'}
                                    {tx.currency === 'USD'
                                      ? formatAmountInCurrency(Number(tx.amount), 'USD')
                                      : formatAmountBob(Number(tx.amount_bob))}
                                  </p>
                                  {tx.currency === 'USD' ? (
                                    <p className="text-[11px] text-text-muted">
                                      ≈ {formatAmountBob(Number(tx.amount_bob))} @{' '}
                                      {Number(tx.exchange_rate)}
                                    </p>
                                  ) : isCrossExpense && acc ? (
                                    <p className="text-[11px] text-text-muted">
                                      {acc.name} @ {Number(tx.exchange_rate)}
                                    </p>
                                  ) : null}
                                </>
                              )}
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Card>
            </div>

            <div className="flex flex-col gap-5">
              <Card>
                <CardHeader
                  title="Suscripciones"
                  action={
                    <button
                      type="button"
                      onClick={() => setTab('presupuestos')}
                      className="text-[12px] text-text-secondary hover:text-text-primary cursor-pointer"
                    >
                      Gestionar
                    </button>
                  }
                />
                <p className="text-[18px] font-semibold font-mono tabular-nums text-text-primary">
                  {formatAmountBob(overview.subscriptions_summary.monthly_equivalent_bob)}
                  <span className="text-[12px] font-normal text-text-muted"> / mes est.</span>
                </p>
                {overview.subscriptions_summary.next_due ? (
                  <p className="text-[12px] text-text-secondary mt-1.5 tabular-nums">
                    Próximo: {overview.subscriptions_summary.next_due.name} ·{' '}
                    {overview.subscriptions_summary.next_due.next_charge_on}
                  </p>
                ) : (
                  <p className="text-[12px] text-text-muted mt-1.5">
                    Sin suscripciones activas.
                  </p>
                )}
              </Card>
            </div>
          </div>
        </div>
      ) : null}

      {/* MOVIMIENTOS */}
      {tab === 'movimientos' ? (
        <Card>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 pb-4 mb-3 border-b border-border-subtle">
            <Input
              placeholder="Buscar descripción o lugar..."
              value={searchTerm}
              onChange={(e) => {
                const value = e.target.value;
                setSearchTerm(value);
                void applyTxFilters({ search: value });
              }}
            />
            <Select
              aria-label="Filtrar por tipo"
              value={filterKind}
              onChange={(e) => {
                const value = e.target.value as TransactionKind | 'all';
                setFilterKind(value);
                void applyTxFilters({ kind: value });
              }}
            >
              <option value="all">Todos los tipos</option>
              <option value="expense">Gastos</option>
              <option value="income">Ingresos</option>
              <option value="transfer">Transferencias</option>
            </Select>
            <Select
              aria-label="Filtrar por categoría"
              value={filterCat}
              onChange={(e) => {
                const value = e.target.value;
                setFilterCat(value);
                void applyTxFilters({ categoryId: value });
              }}
            >
              <option value="">Todas las categorías</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filtrar por billetera"
              value={filterAcc}
              onChange={(e) => {
                const value = e.target.value;
                setFilterAcc(value);
                void applyTxFilters({ accountId: value });
              }}
            >
              <option value="">Todas las billeteras</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.currency})
                </option>
              ))}
            </Select>
          </div>

          {transactions.length === 0 ? (
            <p className="text-[13px] text-text-secondary py-6 text-center">
              No se encontraron movimientos con estos filtros.
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              <ul className="divide-y divide-border-subtle">
                {transactions.map((tx) => {
                  const cat = tx.category_id ? categoryMap.get(tx.category_id) : null;
                  const acc = tx.account_id ? accountMap.get(tx.account_id) : null;
                  const destAcc = tx.transfer_account_id
                    ? accountMap.get(tx.transfer_account_id)
                    : null;
                  const isCrossTransfer = Boolean(
                    tx.kind === 'transfer' &&
                      tx.transfer_amount != null &&
                      destAcc &&
                      destAcc.currency !== tx.currency,
                  );
                  const isCrossExpense = Boolean(
                    tx.kind !== 'transfer' && acc && acc.currency !== tx.currency,
                  );
                  return (
                    <li key={tx.id}>
                      <button
                        type="button"
                        onClick={() => openEditTransaction(tx)}
                        className="w-full flex items-center justify-between gap-3 py-3 px-2 -mx-2 rounded-sm hover:bg-surface-2 text-left cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-[14px] text-text-primary truncate">
                            {tx.description || cat?.name || TRANSACTION_KIND_LABELS[tx.kind]}
                          </p>
                          <p className="text-[12px] text-text-muted tabular-nums truncate">
                            {tx.local_date} · {TRANSACTION_KIND_LABELS[tx.kind]}
                            {tx.kind === 'transfer'
                              ? ` · ${acc?.name ?? 'Origen'} → ${destAcc?.name ?? 'Destino'}`
                              : `${cat ? ` · ${cat.name}` : ''}${acc ? ` · ${acc.name}` : ''}`}
                            {tx.merchant ? ` · ${tx.merchant}` : ''}
                          </p>
                        </div>
                        <div className="text-right shrink-0 font-mono tabular-nums">
                          {tx.kind === 'transfer' ? (
                            <>
                              <p className="text-[13px] font-medium text-text-secondary">
                                {isCrossTransfer && destAcc
                                  ? `${formatAmountInCurrency(Number(tx.amount), tx.currency)} → ${formatAmountInCurrency(Number(tx.transfer_amount), destAcc.currency)}`
                                  : formatAmountInCurrency(Number(tx.amount), tx.currency)}
                              </p>
                              {isCrossTransfer ? (
                                <p className="text-[11px] text-text-muted">
                                  @ {Number(tx.exchange_rate)}
                                </p>
                              ) : null}
                            </>
                          ) : (
                            <>
                              <p
                                className={cn(
                                  'text-[13px] font-medium',
                                  tx.kind === 'income'
                                    ? 'text-status-success'
                                    : 'text-text-primary',
                                )}
                              >
                                {tx.kind === 'income' ? '+' : '-'}
                                {tx.currency === 'USD'
                                  ? formatAmountInCurrency(Number(tx.amount), 'USD')
                                  : formatAmountBob(Number(tx.amount_bob))}
                              </p>
                              {tx.currency === 'USD' ? (
                                <p className="text-[11px] text-text-muted">
                                  ≈ {formatAmountBob(Number(tx.amount_bob))} @{' '}
                                  {Number(tx.exchange_rate)}
                                </p>
                              ) : isCrossExpense && acc ? (
                                <p className="text-[11px] text-text-muted">
                                  {acc.name} @ {Number(tx.exchange_rate)}
                                </p>
                              ) : null}
                            </>
                          )}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {hasMoreTx ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void applyTxFilters({ append: true })}
                  className="self-center"
                >
                  Cargar más
                </Button>
              ) : null}
            </div>
          )}
        </Card>
      ) : null}

      {/* PRESUPUESTOS, SUSCRIPCIONES Y CUENTAS */}
      {tab === 'presupuestos' && overview ? (
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Presupuestos */}
            <Card>
              <CardHeader
                title="Presupuestos"
                description="Alerta visual al llegar al 80 % y 100 %."
              />

              <form onSubmit={handleSaveBudget} className="grid grid-cols-1 sm:grid-cols-[1fr_110px_110px_auto] gap-2 mb-4 pb-4 border-b border-border-subtle">
                <Select
                  aria-label="Categoría de presupuesto"
                  value={budgetCatId}
                  onChange={(e) => setBudgetCatId(e.target.value)}
                  required
                >
                  <option value="">Categoría…</option>
                  {expenseCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
                <Select
                  aria-label="Periodo"
                  value={budgetPeriod}
                  onChange={(e) => setBudgetPeriod(e.target.value as BudgetPeriod)}
                >
                  {BUDGET_PERIODS.map((p) => (
                    <option key={p} value={p}>
                      {BUDGET_PERIOD_LABELS[p]}
                    </option>
                  ))}
                </Select>
                <Input
                  type="text"
                  inputMode="decimal"
                  placeholder="Bs límite"
                  value={budgetAmount}
                  onChange={(e) => setBudgetAmount(e.target.value)}
                  className="font-mono tabular-nums"
                  required
                />
                <Button type="submit" variant="secondary" loading={savingBudget}>
                  Guardar
                </Button>
              </form>

              {overview.budget_progress.length === 0 ? (
                <p className="text-[13px] text-text-secondary">
                  Aún no definiste presupuestos.
                </p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {overview.budget_progress.map((b) => (
                    <li key={b.id} className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2 text-[13px]">
                        <button
                          type="button"
                          onClick={() => {
                            setBudgetCatId(b.category_id);
                            setBudgetPeriod(b.period);
                            setBudgetAmount(String(Number(b.amount_bob)));
                            toast(`Editando presupuesto de ${b.category_name}`, 'neutral');
                          }}
                          className="font-medium text-text-primary hover:underline truncate text-left cursor-pointer"
                        >
                          {b.category_name}{' '}
                          <span className="text-[11px] font-normal text-text-muted">
                            ({BUDGET_PERIOD_LABELS[b.period]})
                          </span>
                        </button>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={cn(
                              'font-mono tabular-nums text-[12px]',
                              b.status === 'exceeded'
                                ? 'text-status-danger'
                                : b.status === 'warning'
                                  ? 'text-status-warning'
                                  : 'text-text-secondary',
                            )}
                          >
                            {formatAmountBob(b.spent_bob)} / {formatAmountBob(b.amount_bob)}
                          </span>
                          <IconButton
                            label="Eliminar presupuesto"
                            onClick={async () => {
                              await archiveBudget(b.id);
                              await loadAll();
                            }}
                          >
                            <Trash2 className="size-3.5" />
                          </IconButton>
                        </div>
                      </div>
                      <div className="h-2 w-full rounded-full bg-surface-2 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(100, Math.max(2, b.pct))}%`,
                            backgroundColor:
                              b.status === 'exceeded'
                                ? 'var(--status-danger)'
                                : b.status === 'warning'
                                  ? 'var(--status-warning)'
                                  : 'var(--status-success)',
                          }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            {/* Suscripciones */}
            <Card>
              <CardHeader
                title="Suscripciones"
                description={`Equivalente mensual: ${formatAmountBob(overview.subscriptions_summary.monthly_equivalent_bob)}`}
                action={
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setEditingSub(null);
                      setSubKey((k) => k + 1);
                      setSubOpen(true);
                    }}
                    icon={<Plus className="size-3.5" />}
                  >
                    Nueva
                  </Button>
                }
              />

              {subscriptions.length === 0 ? (
                <p className="text-[13px] text-text-secondary">
                  Añade tus suscripciones para recibir aviso Web Push antes de cada cobro.
                </p>
              ) : (
                <ul className="divide-y divide-border-subtle">
                  {subscriptions.map((sub) => (
                    <li key={sub.id} className="flex items-center justify-between gap-2 py-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSub(sub);
                          setSubKey((k) => k + 1);
                          setSubOpen(true);
                        }}
                        className="min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <p className="text-[14px] font-medium text-text-primary truncate">
                          {sub.name}
                          {!sub.is_active ? (
                            <span className="ml-2 text-[11px] text-text-muted">(pausada)</span>
                          ) : null}
                        </p>
                        <p className="text-[12px] text-text-muted font-mono tabular-nums">
                          {formatAmountInCurrency(Number(sub.amount), sub.currency)} ·{' '}
                          {SUBSCRIPTION_CYCLE_LABELS[sub.cycle]} · próx. {sub.next_charge_on}
                        </p>
                      </button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => void handleRecordSubCharge(sub)}
                      >
                        Cobrar
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          {/* Billeteras y saldo vivo */}
          <Card>
            <CardHeader
              title="Billeteras"
              description="Saldo vivo activo por defecto en cada billetera independiente (BOB o USD)."
            />

            <form onSubmit={handleSaveAccount} className="grid grid-cols-1 sm:grid-cols-[1fr_140px_92px_120px_auto] gap-2.5 items-end pb-4 mb-4 border-b border-border-subtle">
              <Field id="acc-name" label="Nombre">
                <Input
                  id="acc-name"
                  value={accName}
                  onChange={(e) => setAccName(e.target.value)}
                  placeholder="Ej: Banco Unión QR"
                  maxLength={80}
                  required
                />
              </Field>
              <Field id="acc-kind" label="Tipo">
                <Select
                  id="acc-kind"
                  value={accKind}
                  onChange={(e) => setAccKind(e.target.value as AccountKind)}
                >
                  {ACCOUNT_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {ACCOUNT_KIND_LABELS[k]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field id="acc-curr" label="Moneda">
                <Select
                  id="acc-curr"
                  value={accCurrency}
                  onChange={(e) => setAccCurrency(e.target.value as CurrencyCode)}
                >
                  {CURRENCY_CODES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field id="acc-open" label="Saldo inicial">
                <Input
                  id="acc-open"
                  type="text"
                  inputMode="decimal"
                  value={accOpening}
                  onChange={(e) => setAccOpening(e.target.value)}
                  className="font-mono tabular-nums"
                />
              </Field>
              <Button type="submit" variant="secondary" loading={savingAcc}>
                Añadir
              </Button>
            </form>

            <ul className="divide-y divide-border-subtle">
              {accounts.map((acc) => {
                const walletSummary = overview.account_balances.find((b) => b.id === acc.id);
                const live = walletSummary?.live_balance;
                return (
                  <li key={acc.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <button
                      type="button"
                      onClick={() => openEditWallet(acc)}
                      className="min-w-0 flex-1 text-left cursor-pointer hover:opacity-85"
                    >
                      <p className="text-[14px] font-medium text-text-primary">{acc.name}</p>
                      <p className="text-[12px] text-text-muted">
                        {ACCOUNT_KIND_LABELS[acc.kind]} · {acc.currency}
                        {live !== null && live !== undefined
                          ? ` · Saldo vivo: ${formatAmountInCurrency(Number(live), acc.currency)}`
                          : ''}
                      </p>
                    </button>
                    <div className="flex items-center gap-2">
                      {walletSummary ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => openAdjustWallet(walletSummary)}
                        >
                          Ajustar
                        </Button>
                      ) : null}
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => void handleToggleAccountTrack(acc)}
                      >
                        {acc.track_balance ? 'Ocultar saldo' : 'Activar saldo vivo'}
                      </Button>
                      <IconButton
                        label={`Archivar ${acc.name}`}
                        onClick={async () => {
                          await archiveAccount(acc.id);
                          await loadAll();
                        }}
                      >
                        <Trash2 className="size-3.5" />
                      </IconButton>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>
      ) : null}

      {/* REGLA 48 H */}
      {tab === 'regla48' && overview ? (
        <div className="flex flex-col gap-5">
          <Card>
            <CardHeader
              title="Compras en espera (Regla 48 h)"
              description={`Ahorro total evitado: ${formatAmountBob(overview.cooldown_summary.saved_total_bob)} (${overview.cooldown_summary.skipped_count} compras descartadas)`}
              action={
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setCooldownOpen(true)}
                  icon={<Plus className="size-3.5" />}
                >
                  Añadir deseo
                </Button>
              }
            />

            {waitingCooldowns.length === 0 ? (
              <EmptyState
                icon={<ShieldCheck className="size-5 text-text-muted" strokeWidth={1.75} />}
                title="Nada en espera"
                description="Cuando quieras hacer una compra impulsiva, ponla aquí 48 horas. Te avisamos por Web Push al vencer."
              />
            ) : (
              <ul className="divide-y divide-border-subtle">
                {waitingCooldowns.map((item) => {
                  const status = formatRemainingCooldown(item.unlocks_at, nowMs);
                  return (
                    <li
                      key={item.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCooldown(item);
                          setCooldownOpen(true);
                        }}
                        className="min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-[14px] font-medium text-text-primary truncate">
                            {item.item_name}
                          </span>
                          <span
                            className={cn(
                              'text-[11px] font-mono px-1.5 py-0.5 rounded-xs shrink-0',
                              status.ready
                                ? 'bg-status-warning-bg text-status-warning'
                                : 'bg-surface-2 text-text-secondary',
                            )}
                          >
                            {status.label}
                          </span>
                        </div>
                        <p className="text-[12px] text-text-muted tabular-nums mt-0.5">
                          {formatAmountBob(Number(item.est_amount_bob))}
                          {item.reason ? ` · ${item.reason}` : ''}
                        </p>
                      </button>

                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void handleDecideCooldown(item, 'skipped')}
                          icon={<X className="size-3.5" />}
                        >
                          No comprar
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => void handleDecideCooldown(item, 'bought')}
                          icon={<Check className="size-3.5" />}
                        >
                          Comprar
                        </Button>
                        <IconButton
                          label="Eliminar"
                          onClick={() => void handleDeleteCooldown(item)}
                        >
                          <Trash2 className="size-3.5" />
                        </IconButton>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {decidedCooldowns.length > 0 ? (
            <Card>
              <CardHeader title="Historial de decisiones" />
              <ul className="divide-y divide-border-subtle">
                {decidedCooldowns.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCooldown(item);
                        setCooldownOpen(true);
                      }}
                      className="w-full flex items-center justify-between gap-2 py-2.5 px-2 -mx-2 rounded-sm hover:bg-surface-2 text-left text-[13px] cursor-pointer"
                    >
                      <span className="text-text-primary truncate">{item.item_name}</span>
                      <span
                        className={cn(
                          'shrink-0 font-mono tabular-nums',
                          item.decision === 'skipped'
                            ? 'text-status-success'
                            : 'text-text-secondary',
                        )}
                      >
                        {item.decision === 'skipped'
                          ? `Ahorrado ${formatAmountBob(Number(item.est_amount_bob))}`
                          : `Comprado ${formatAmountBob(Number(item.est_amount_bob))}`}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
        </div>
      ) : null}

      {/* GRÁFICAS Y STARTUP */}
      {tab === 'graficas' && overview ? (
        <div className="flex flex-col gap-5">
          <MoneyChartsPanel overview={overview} />
          <VenturesPanel
            ventures={overview.venture_summary}
            boards={boards}
            onChanged={loadAll}
            onQuickTxForVenture={(ventureId) =>
              openNewTransaction({ kind: 'expense', ventureId })
            }
          />
        </div>
      ) : null}

      <TransactionSheet
        key={txKey}
        open={txOpen}
        onClose={() => {
          setTxOpen(false);
          setEditingTx(null);
          stripActionParams();
        }}
        initialTx={editingTx}
        defaultKind={txDefaultKind}
        defaultAmount={txDefaultAmount}
        defaultDescription={txDefaultDesc}
        defaultVentureId={txDefaultVentureId}
        defaultAccountId={txDefaultAccountId}
        defaultLocalDate={todayLocal}
        defaultUsdRate={overview?.default_usd_bob_rate ?? 6.96}
        accounts={accounts}
        categories={categories}
        ventures={venturesForSelect}
        saving={savingTx}
        onSave={handleSaveTx}
        onArchive={handleArchiveTx}
      />

      <CooldownSheet
        open={cooldownOpen}
        onClose={() => {
          setCooldownOpen(false);
          setEditingCooldown(null);
          stripActionParams();
        }}
        initialCooldown={editingCooldown}
        categories={categories}
        saving={savingCooldown}
        onSave={handleSaveCooldown}
        onUpdate={handleUpdateCooldown}
        onDelete={handleDeleteCooldown}
      />

      <WalletSheet
        key={walletSheetKey}
        open={walletSheetOpen}
        onClose={() => {
          setWalletSheetOpen(false);
          setEditingWallet(null);
        }}
        initialAccount={editingWallet}
        saving={savingWallet}
        onSave={handleSaveWallet}
        onArchive={async (id) => {
          await archiveAccount(id);
          setWalletSheetOpen(false);
          setEditingWallet(null);
          toast('Billetera archivada', 'success');
          await loadAll();
        }}
      />

      <AdjustBalanceSheet
        key={adjustKey}
        open={Boolean(adjustingWallet)}
        onClose={() => setAdjustingWallet(null)}
        wallet={adjustingWallet}
        saving={savingAdjust}
        onConfirm={handleConfirmAdjustBalance}
      />

      <SubscriptionSheet
        key={subKey}
        open={subOpen}
        onClose={() => {
          setSubOpen(false);
          setEditingSub(null);
        }}
        initialSub={editingSub}
        defaultLocalDate={todayLocal}
        accounts={accounts}
        categories={categories}
        saving={savingSub}
        onSave={handleSaveSub}
        onArchive={handleArchiveSub}
      />
    </div>
  );
}
