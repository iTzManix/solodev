import type {
  AccountKind,
  AccountRow,
  BoardRow,
  BudgetPeriod,
  BudgetRow,
  CategoryColorToken,
  CooldownDecision,
  CurrencyCode,
  MoneyCategoryKind,
  MoneyCategoryRow,
  PurchaseCooldownRow,
  SubscriptionCycle,
  SubscriptionRow,
  TransactionKind,
  TransactionRow,
  VentureRow,
  VentureStage,
} from '@/shared/types/database';

export type AccountWithBalance = {
  id: string;
  name: string;
  kind: AccountKind;
  currency: CurrencyCode;
  track_balance: boolean;
  opening_balance: number;
  live_balance: number | null;
  tx_count?: number;
  month_delta?: number | null;
};

export type BudgetProgressItem = {
  id: string;
  category_id: string;
  category_name: string;
  category_icon: string;
  category_color_token: CategoryColorToken;
  period: BudgetPeriod;
  amount_bob: number;
  spent_bob: number;
  pct: number;
  status: 'ok' | 'warning' | 'exceeded';
};

export type CategoryMonthTotal = {
  category_id: string | null;
  name: string;
  icon: string;
  color_token: CategoryColorToken;
  amount_bob: number;
  tx_count: number;
};

export type VentureSummaryItem = {
  id: string;
  name: string;
  stage: VentureStage;
  description: string;
  board_id: string | null;
  income_bob: number;
  expense_bob: number;
  month_income_bob: number;
  month_expense_bob: number;
};

export type MoneyOverviewPayload = {
  reference_date: string;
  default_usd_bob_rate: number;
  today: {
    expense_bob: number;
    income_bob: number;
    tx_count: number;
  };
  week: {
    week_start: string;
    week_end: string;
    expense_bob: number;
    income_bob: number;
  };
  month: {
    month_start: string;
    month_end: string;
    expense_bob: number;
    income_bob: number;
    net_bob: number;
    tx_count: number;
  };
  by_category_month: CategoryMonthTotal[];
  daily_trend: Array<{ local_date: string; expense_bob: number; income_bob: number }>;
  weekly_trend: Array<{ week_start: string; expense_bob: number; income_bob: number }>;
  monthly_trend: Array<{ month_key: string; expense_bob: number; income_bob: number }>;
  account_balances: AccountWithBalance[];
  budget_progress: BudgetProgressItem[];
  cooldown_summary: {
    waiting_count: number;
    ready_count: number;
    skipped_count: number;
    saved_total_bob: number;
    bought_count: number;
    bought_total_bob: number;
  };
  subscriptions_summary: {
    active_count: number;
    monthly_equivalent_bob: number;
    next_due: {
      id: string;
      name: string;
      next_charge_on: string;
      amount: number;
      currency: CurrencyCode;
    } | null;
  };
  venture_summary: VentureSummaryItem[];
};

export type TransactionFilters = {
  kind?: TransactionKind | 'all';
  categoryId?: string;
  accountId?: string;
  ventureId?: string;
  search?: string;
  limit?: number;
  offset?: number;
};

export type {
  AccountKind,
  AccountRow,
  BoardRow,
  BudgetPeriod,
  BudgetRow,
  CategoryColorToken,
  CooldownDecision,
  CurrencyCode,
  MoneyCategoryKind,
  MoneyCategoryRow,
  PurchaseCooldownRow,
  SubscriptionCycle,
  SubscriptionRow,
  TransactionKind,
  TransactionRow,
  VentureRow,
  VentureStage,
};
