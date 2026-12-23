-- F4 Money & Ventures schema:
--   accounts, money_categories, ventures, subscriptions,
--   transactions, budgets, purchase_cooldowns
-- + RPCs:
--   ensure_money_bootstrap()
--   money_overview(date)
--   today_overview(date) [updated to add money_today]
--
-- Security: RLS enabled on all tables, owner_id = (select auth.uid()), zero anon grants,
--   every FK column has its own covering index (leading FK column),
--   all RPCs are SECURITY INVOKER with search_path = ''.
-- NOTE: Never qualify extract(...) as pg_catalog.extract(...) in PostgreSQL.

-- ---------------------------------------------------------------------------
-- 1. public.accounts
-- ---------------------------------------------------------------------------
create table public.accounts (
  id              uuid primary key default gen_random_uuid(),
  owner_id        text not null default auth.uid() references auth."user"(id) on delete cascade,
  name            text not null check (char_length(name) between 1 and 80),
  kind            text not null default 'cash' check (kind in ('cash', 'bank', 'card', 'wallet')),
  currency        char(3) not null default 'BOB' check (currency in ('BOB', 'USD')),
  track_balance   boolean not null default false,
  opening_balance numeric(14, 2) not null default 0 check (opening_balance between -999999999 and 999999999),
  position        smallint not null default 0 check (position >= 0),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  archived_at     timestamptz
);

create index accounts_owner_pos_idx on public.accounts (owner_id, position);

alter table public.accounts enable row level security;

create policy "accounts_select_own" on public.accounts
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "accounts_insert_own" on public.accounts
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "accounts_update_own" on public.accounts
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "accounts_delete_own" on public.accounts
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.accounts to authenticated;

create trigger accounts_touch_updated_at
  before update on public.accounts
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 2. public.money_categories
-- ---------------------------------------------------------------------------
create table public.money_categories (
  id          uuid primary key default gen_random_uuid(),
  owner_id    text not null default auth.uid() references auth."user"(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 80),
  kind        text not null default 'expense' check (kind in ('income', 'expense')),
  parent_id   uuid references public.money_categories(id) on delete set null,
  icon        text not null default 'Wallet' check (char_length(icon) between 1 and 40),
  color_token text not null default 'green' check (
    color_token in ('indigo', 'cyan', 'emerald', 'green', 'amber', 'blue', 'violet', 'rose', 'zinc')
  ),
  position    smallint not null default 0 check (position >= 0),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  archived_at timestamptz
);

create index money_categories_owner_kind_idx on public.money_categories (owner_id, kind, position);
create index money_categories_parent_idx on public.money_categories (parent_id);

alter table public.money_categories enable row level security;

create policy "money_categories_select_own" on public.money_categories
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "money_categories_insert_own" on public.money_categories
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "money_categories_update_own" on public.money_categories
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "money_categories_delete_own" on public.money_categories
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.money_categories to authenticated;

create trigger money_categories_touch_updated_at
  before update on public.money_categories
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 3. public.ventures
-- ---------------------------------------------------------------------------
create table public.ventures (
  id          uuid primary key default gen_random_uuid(),
  owner_id    text not null default auth.uid() references auth."user"(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 120),
  stage       text not null default 'building' check (
    stage in ('idea', 'validating', 'building', 'launched', 'paused')
  ),
  description text not null default '' check (char_length(description) <= 2000),
  board_id    uuid references public.boards(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  archived_at timestamptz
);

create index ventures_owner_idx on public.ventures (owner_id, stage);
create index ventures_board_idx on public.ventures (board_id);

alter table public.ventures enable row level security;

create policy "ventures_select_own" on public.ventures
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "ventures_insert_own" on public.ventures
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "ventures_update_own" on public.ventures
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "ventures_delete_own" on public.ventures
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.ventures to authenticated;

create trigger ventures_touch_updated_at
  before update on public.ventures
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 4. public.subscriptions
-- ---------------------------------------------------------------------------
create table public.subscriptions (
  id                 uuid primary key default gen_random_uuid(),
  owner_id           text not null default auth.uid() references auth."user"(id) on delete cascade,
  name               text not null check (char_length(name) between 1 and 120),
  amount             numeric(14, 2) not null check (amount > 0 and amount <= 999999999),
  currency           char(3) not null default 'BOB' check (currency in ('BOB', 'USD')),
  cycle              text not null default 'monthly' check (cycle in ('weekly', 'monthly', 'yearly')),
  next_charge_on     date not null,
  category_id        uuid references public.money_categories(id) on delete set null,
  account_id         uuid references public.accounts(id) on delete set null,
  remind_days_before smallint not null default 2 check (remind_days_before between 0 and 30),
  reminder_id        uuid references public.reminders(id) on delete set null,
  is_active          boolean not null default true,
  notes              text not null default '' check (char_length(notes) <= 1000),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  archived_at        timestamptz
);

create index subscriptions_owner_next_idx on public.subscriptions (owner_id, is_active, next_charge_on);
create index subscriptions_category_idx on public.subscriptions (category_id);
create index subscriptions_account_idx on public.subscriptions (account_id);
create index subscriptions_reminder_idx on public.subscriptions (reminder_id);

alter table public.subscriptions enable row level security;

create policy "subscriptions_select_own" on public.subscriptions
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "subscriptions_insert_own" on public.subscriptions
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "subscriptions_update_own" on public.subscriptions
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "subscriptions_delete_own" on public.subscriptions
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.subscriptions to authenticated;

create trigger subscriptions_touch_updated_at
  before update on public.subscriptions
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 5. public.transactions
-- ---------------------------------------------------------------------------
create table public.transactions (
  id                  uuid primary key default gen_random_uuid(),
  owner_id            text not null default auth.uid() references auth."user"(id) on delete cascade,
  account_id          uuid references public.accounts(id) on delete set null,
  category_id         uuid references public.money_categories(id) on delete set null,
  kind                text not null default 'expense' check (kind in ('income', 'expense', 'transfer')),
  amount              numeric(14, 2) not null check (amount > 0 and amount <= 999999999),
  currency            char(3) not null default 'BOB' check (currency in ('BOB', 'USD')),
  exchange_rate       numeric(10, 4) not null default 1 check (exchange_rate > 0 and exchange_rate <= 10000),
  amount_bob          numeric(14, 2) not null check (amount_bob > 0 and amount_bob <= 9999999999),
  occurred_at         timestamptz not null default now(),
  local_date          date not null,
  description         text not null default '' check (char_length(description) <= 200),
  merchant            text not null default '' check (char_length(merchant) <= 120),
  subscription_id     uuid references public.subscriptions(id) on delete set null,
  transfer_account_id uuid references public.accounts(id) on delete set null,
  venture_id          uuid references public.ventures(id) on delete set null,
  notes               text not null default '' check (char_length(notes) <= 2000),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  archived_at         timestamptz,
  constraint transactions_transfer_accounts_valid check (
    kind <> 'transfer' or (
      account_id is not null
      and transfer_account_id is not null
      and account_id <> transfer_account_id
    )
  )
);

create index transactions_owner_date_idx on public.transactions (owner_id, local_date desc, occurred_at desc);
create index transactions_account_idx on public.transactions (account_id);
create index transactions_category_idx on public.transactions (category_id);
create index transactions_subscription_idx on public.transactions (subscription_id);
create index transactions_transfer_account_idx on public.transactions (transfer_account_id);
create index transactions_venture_idx on public.transactions (venture_id);

alter table public.transactions enable row level security;

create policy "transactions_select_own" on public.transactions
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "transactions_insert_own" on public.transactions
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "transactions_update_own" on public.transactions
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "transactions_delete_own" on public.transactions
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.transactions to authenticated;

create trigger transactions_touch_updated_at
  before update on public.transactions
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 6. public.budgets
-- ---------------------------------------------------------------------------
create table public.budgets (
  id          uuid primary key default gen_random_uuid(),
  owner_id    text not null default auth.uid() references auth."user"(id) on delete cascade,
  category_id uuid not null references public.money_categories(id) on delete cascade,
  period      text not null default 'monthly' check (period in ('weekly', 'monthly')),
  amount_bob  numeric(14, 2) not null check (amount_bob > 0 and amount_bob <= 999999999),
  starts_on   date not null default current_date,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  archived_at timestamptz
);

create unique index budgets_owner_cat_period_uidx
  on public.budgets (owner_id, category_id, period)
  where archived_at is null;
create index budgets_owner_idx on public.budgets (owner_id);
create index budgets_category_idx on public.budgets (category_id);

alter table public.budgets enable row level security;

create policy "budgets_select_own" on public.budgets
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "budgets_insert_own" on public.budgets
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "budgets_update_own" on public.budgets
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "budgets_delete_own" on public.budgets
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.budgets to authenticated;

create trigger budgets_touch_updated_at
  before update on public.budgets
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 7. public.purchase_cooldowns (Regla 48 h)
-- ---------------------------------------------------------------------------
create table public.purchase_cooldowns (
  id             uuid primary key default gen_random_uuid(),
  owner_id       text not null default auth.uid() references auth."user"(id) on delete cascade,
  item_name      text not null check (char_length(item_name) between 1 and 140),
  est_amount_bob numeric(14, 2) not null check (est_amount_bob > 0 and est_amount_bob <= 999999999),
  reason         text not null default '' check (char_length(reason) <= 500),
  category_id    uuid references public.money_categories(id) on delete set null,
  unlocks_at     timestamptz not null default (now() + interval '48 hours'),
  reminder_id    uuid references public.reminders(id) on delete set null,
  decision       text not null default 'waiting' check (decision in ('waiting', 'bought', 'skipped')),
  decided_at     timestamptz,
  transaction_id uuid references public.transactions(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index purchase_cooldowns_owner_decision_idx
  on public.purchase_cooldowns (owner_id, decision, unlocks_at);
create index purchase_cooldowns_category_idx on public.purchase_cooldowns (category_id);
create index purchase_cooldowns_reminder_idx on public.purchase_cooldowns (reminder_id);
create index purchase_cooldowns_transaction_idx on public.purchase_cooldowns (transaction_id);

alter table public.purchase_cooldowns enable row level security;

create policy "purchase_cooldowns_select_own" on public.purchase_cooldowns
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "purchase_cooldowns_insert_own" on public.purchase_cooldowns
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "purchase_cooldowns_update_own" on public.purchase_cooldowns
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "purchase_cooldowns_delete_own" on public.purchase_cooldowns
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.purchase_cooldowns to authenticated;

create trigger purchase_cooldowns_touch_updated_at
  before update on public.purchase_cooldowns
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 8. RPC: public.ensure_money_bootstrap()
-- Idempotently seeds default accounts and categories for the authenticated user.
-- ---------------------------------------------------------------------------
create or replace function public.ensure_money_bootstrap()
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_owner text := auth.uid();
  v_acc_count integer;
  v_cat_count integer;
  v_accounts jsonb;
  v_categories jsonb;
begin
  if v_owner is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(v_owner || ':money_bootstrap'));

  select count(*) into v_acc_count
  from public.accounts a
  where a.owner_id = v_owner and a.archived_at is null;

  if v_acc_count = 0 then
    insert into public.accounts (owner_id, name, kind, currency, track_balance, opening_balance, position)
    values
      (v_owner, 'Efectivo', 'cash', 'BOB', false, 0, 0),
      (v_owner, 'Banco / QR', 'bank', 'BOB', false, 0, 1),
      (v_owner, 'Tarjeta USD', 'card', 'USD', false, 0, 2);
  end if;

  select count(*) into v_cat_count
  from public.money_categories c
  where c.owner_id = v_owner and c.archived_at is null;

  if v_cat_count = 0 then
    insert into public.money_categories (owner_id, name, kind, icon, color_token, position)
    values
      (v_owner, 'Alimentación', 'expense', 'Utensils', 'amber', 0),
      (v_owner, 'Pasajes / Transporte', 'expense', 'Bus', 'cyan', 1),
      (v_owner, 'Gym / Salud', 'expense', 'Dumbbell', 'emerald', 2),
      (v_owner, 'Vivienda', 'expense', 'Home', 'indigo', 3),
      (v_owner, 'Educación', 'expense', 'BookOpen', 'violet', 4),
      (v_owner, 'Suscripciones', 'expense', 'Repeat', 'blue', 5),
      (v_owner, 'Ocio', 'expense', 'Heart', 'rose', 6),
      (v_owner, 'Startup', 'expense', 'Terminal', 'blue', 7),
      (v_owner, 'Otros gastos', 'expense', 'Wallet', 'zinc', 8),
      (v_owner, 'Salario / Freelance', 'income', 'Briefcase', 'green', 0),
      (v_owner, 'Startup / Ingresos', 'income', 'TrendingUp', 'emerald', 1),
      (v_owner, 'Otros ingresos', 'income', 'PlusCircle', 'cyan', 2);
  end if;

  select coalesce(
    pg_catalog.jsonb_agg(pg_catalog.to_jsonb(a) order by a.position asc, a.created_at asc),
    '[]'::jsonb
  )
  into v_accounts
  from public.accounts a
  where a.owner_id = v_owner and a.archived_at is null;

  select coalesce(
    pg_catalog.jsonb_agg(pg_catalog.to_jsonb(c) order by c.kind asc, c.position asc, c.created_at asc),
    '[]'::jsonb
  )
  into v_categories
  from public.money_categories c
  where c.owner_id = v_owner and c.archived_at is null;

  return pg_catalog.jsonb_build_object(
    'accounts', v_accounts,
    'categories', v_categories
  );
end;
$$;

revoke all on function public.ensure_money_bootstrap() from public;
grant execute on function public.ensure_money_bootstrap() to authenticated;

-- ---------------------------------------------------------------------------
-- 9. RPC: public.money_overview(p_reference_date date)
-- Aggregated dashboard query for /dinero.
-- ---------------------------------------------------------------------------
create or replace function public.money_overview(p_reference_date date)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid text := auth.uid();
  v_week_starts_on integer := 1;
  v_usd_rate numeric(10, 4) := 6.96;
  v_isodow integer;
  v_week_start date;
  v_week_end date;
  v_month_start date;
  v_month_end date;
  v_today jsonb;
  v_week jsonb;
  v_month jsonb;
  v_by_category jsonb;
  v_daily_trend jsonb;
  v_weekly_trend jsonb;
  v_monthly_trend jsonb;
  v_account_balances jsonb;
  v_budget_progress jsonb;
  v_cooldown_summary jsonb;
  v_subscriptions_summary jsonb;
  v_venture_summary jsonb;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select
    coalesce(week_starts_on, 1),
    coalesce(default_usd_bob_rate, 6.96)
  into v_week_starts_on, v_usd_rate
  from public.profiles
  where owner_id = v_uid;

  if v_week_starts_on not in (1, 7) then
    v_week_starts_on := 1;
  end if;
  if v_usd_rate is null or v_usd_rate <= 0 then
    v_usd_rate := 6.96;
  end if;

  v_isodow := extract(isodow from p_reference_date)::integer;
  v_week_start := p_reference_date - ((v_isodow - v_week_starts_on + 7) % 7);
  v_week_end := v_week_start + 6;
  v_month_start := pg_catalog.date_trunc('month', p_reference_date::timestamp)::date;
  v_month_end := (v_month_start + interval '1 month' - interval '1 day')::date;

  -- Today
  select pg_catalog.jsonb_build_object(
    'expense_bob', pg_catalog.round(coalesce(sum(t.amount_bob) filter (where t.kind = 'expense'), 0), 2),
    'income_bob', pg_catalog.round(coalesce(sum(t.amount_bob) filter (where t.kind = 'income'), 0), 2),
    'tx_count', count(*)::integer
  )
  into v_today
  from public.transactions t
  where t.owner_id = v_uid
    and t.archived_at is null
    and t.local_date = p_reference_date;

  -- Week
  select pg_catalog.jsonb_build_object(
    'week_start', v_week_start,
    'week_end', v_week_end,
    'expense_bob', pg_catalog.round(coalesce(sum(t.amount_bob) filter (where t.kind = 'expense'), 0), 2),
    'income_bob', pg_catalog.round(coalesce(sum(t.amount_bob) filter (where t.kind = 'income'), 0), 2)
  )
  into v_week
  from public.transactions t
  where t.owner_id = v_uid
    and t.archived_at is null
    and t.local_date between v_week_start and v_week_end;

  -- Month
  select pg_catalog.jsonb_build_object(
    'month_start', v_month_start,
    'month_end', v_month_end,
    'expense_bob', pg_catalog.round(coalesce(sum(t.amount_bob) filter (where t.kind = 'expense'), 0), 2),
    'income_bob', pg_catalog.round(coalesce(sum(t.amount_bob) filter (where t.kind = 'income'), 0), 2),
    'net_bob', pg_catalog.round(
      coalesce(sum(t.amount_bob) filter (where t.kind = 'income'), 0)
      - coalesce(sum(t.amount_bob) filter (where t.kind = 'expense'), 0),
      2
    ),
    'tx_count', count(*)::integer
  )
  into v_month
  from public.transactions t
  where t.owner_id = v_uid
    and t.archived_at is null
    and t.local_date between v_month_start and v_month_end;

  -- Expenses by category (current month)
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'category_id', sub.category_id,
        'name', sub.name,
        'icon', sub.icon,
        'color_token', sub.color_token,
        'amount_bob', pg_catalog.round(sub.amount_bob, 2),
        'tx_count', sub.tx_count
      ) order by sub.amount_bob desc
    ),
    '[]'::jsonb
  )
  into v_by_category
  from (
    select
      t.category_id,
      coalesce(c.name, 'Sin categoría') as name,
      coalesce(c.icon, 'Wallet') as icon,
      coalesce(c.color_token, 'zinc') as color_token,
      sum(t.amount_bob) as amount_bob,
      count(*)::integer as tx_count
    from public.transactions t
    left join public.money_categories c on c.id = t.category_id and c.owner_id = v_uid
    where t.owner_id = v_uid
      and t.archived_at is null
      and t.kind = 'expense'
      and t.local_date between v_month_start and v_month_end
    group by t.category_id, c.name, c.icon, c.color_token
  ) sub;

  -- Daily trend (last 30 days)
  with days as (
    select (p_reference_date - i)::date as day_date
    from pg_catalog.generate_series(29, 0, -1) as i
  ),
  agg as (
    select
      t.local_date,
      coalesce(sum(t.amount_bob) filter (where t.kind = 'expense'), 0) as expense_bob,
      coalesce(sum(t.amount_bob) filter (where t.kind = 'income'), 0) as income_bob
    from public.transactions t
    where t.owner_id = v_uid
      and t.archived_at is null
      and t.local_date between (p_reference_date - 29) and p_reference_date
    group by t.local_date
  )
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'local_date', d.day_date,
        'expense_bob', pg_catalog.round(coalesce(a.expense_bob, 0), 2),
        'income_bob', pg_catalog.round(coalesce(a.income_bob, 0), 2)
      ) order by d.day_date asc
    ),
    '[]'::jsonb
  )
  into v_daily_trend
  from days d
  left join agg a on a.local_date = d.day_date;

  -- Weekly trend (last 12 weeks)
  with weeks as (
    select (v_week_start - (i * 7))::date as wk_start
    from pg_catalog.generate_series(11, 0, -1) as i
  ),
  agg as (
    select
      (t.local_date - ((extract(isodow from t.local_date)::integer - v_week_starts_on + 7) % 7))::date as wk_start,
      coalesce(sum(t.amount_bob) filter (where t.kind = 'expense'), 0) as expense_bob,
      coalesce(sum(t.amount_bob) filter (where t.kind = 'income'), 0) as income_bob
    from public.transactions t
    where t.owner_id = v_uid
      and t.archived_at is null
      and t.local_date between (v_week_start - (11 * 7)) and v_week_end
    group by 1
  )
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'week_start', w.wk_start,
        'expense_bob', pg_catalog.round(coalesce(a.expense_bob, 0), 2),
        'income_bob', pg_catalog.round(coalesce(a.income_bob, 0), 2)
      ) order by w.wk_start asc
    ),
    '[]'::jsonb
  )
  into v_weekly_trend
  from weeks w
  left join agg a on a.wk_start = w.wk_start;

  -- Monthly trend (last 6 months)
  with months as (
    select (v_month_start - (i || ' months')::interval)::date as m_start
    from pg_catalog.generate_series(5, 0, -1) as i
  ),
  agg as (
    select
      pg_catalog.date_trunc('month', t.local_date::timestamp)::date as m_start,
      coalesce(sum(t.amount_bob) filter (where t.kind = 'expense'), 0) as expense_bob,
      coalesce(sum(t.amount_bob) filter (where t.kind = 'income'), 0) as income_bob
    from public.transactions t
    where t.owner_id = v_uid
      and t.archived_at is null
      and t.local_date between (v_month_start - interval '5 months')::date and v_month_end
    group by 1
  )
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'month_key', pg_catalog.to_char(m.m_start::timestamp, 'YYYY-MM'),
        'expense_bob', pg_catalog.round(coalesce(a.expense_bob, 0), 2),
        'income_bob', pg_catalog.round(coalesce(a.income_bob, 0), 2)
      ) order by m.m_start asc
    ),
    '[]'::jsonb
  )
  into v_monthly_trend
  from months m
  left join agg a on a.m_start = m.m_start;

  -- Accounts with optional live balance (computed in the account's own currency)
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', a.id,
        'name', a.name,
        'kind', a.kind,
        'currency', pg_catalog.btrim(a.currency),
        'track_balance', a.track_balance,
        'opening_balance', a.opening_balance,
        'live_balance', case
          when a.track_balance then pg_catalog.round(
            a.opening_balance
            + coalesce((
              select sum(
                case
                  when t.kind = 'income' and t.account_id = a.id then
                    case when t.currency = a.currency then t.amount
                         when a.currency = 'BOB' then t.amount_bob
                         else t.amount_bob / v_usd_rate end
                  when t.kind = 'expense' and t.account_id = a.id then
                    -1 * (case when t.currency = a.currency then t.amount
                               when a.currency = 'BOB' then t.amount_bob
                               else t.amount_bob / v_usd_rate end)
                  when t.kind = 'transfer' and t.account_id = a.id then
                    -1 * (case when t.currency = a.currency then t.amount
                               when a.currency = 'BOB' then t.amount_bob
                               else t.amount_bob / v_usd_rate end)
                  when t.kind = 'transfer' and t.transfer_account_id = a.id then
                    case when t.currency = a.currency then t.amount
                         when a.currency = 'BOB' then t.amount_bob
                         else t.amount_bob / v_usd_rate end
                  else 0
                end
              )
              from public.transactions t
              where t.owner_id = v_uid
                and t.archived_at is null
                and (t.account_id = a.id or t.transfer_account_id = a.id)
            ), 0),
            2
          )
          else null
        end
      ) order by a.position asc, a.created_at asc
    ),
    '[]'::jsonb
  )
  into v_account_balances
  from public.accounts a
  where a.owner_id = v_uid and a.archived_at is null;

  -- Budget progress
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', sub.id,
        'category_id', sub.category_id,
        'category_name', sub.category_name,
        'category_icon', sub.category_icon,
        'category_color_token', sub.category_color_token,
        'period', sub.period,
        'amount_bob', pg_catalog.round(sub.amount_bob, 2),
        'spent_bob', pg_catalog.round(sub.spent_bob, 2),
        'pct', case when sub.amount_bob > 0 then pg_catalog.round((sub.spent_bob / sub.amount_bob) * 100, 1) else 0 end,
        'status', case
          when sub.spent_bob >= sub.amount_bob then 'exceeded'
          when sub.spent_bob >= sub.amount_bob * 0.8 then 'warning'
          else 'ok'
        end
      ) order by (sub.spent_bob / greatest(sub.amount_bob, 1)) desc
    ),
    '[]'::jsonb
  )
  into v_budget_progress
  from (
    select
      b.id,
      b.category_id,
      c.name as category_name,
      c.icon as category_icon,
      c.color_token as category_color_token,
      b.period,
      b.amount_bob,
      coalesce((
        select sum(t.amount_bob)
        from public.transactions t
        where t.owner_id = v_uid
          and t.archived_at is null
          and t.kind = 'expense'
          and t.category_id = b.category_id
          and (
            (b.period = 'monthly' and t.local_date between v_month_start and v_month_end)
            or (b.period = 'weekly' and t.local_date between v_week_start and v_week_end)
          )
      ), 0) as spent_bob
    from public.budgets b
    join public.money_categories c on c.id = b.category_id and c.owner_id = v_uid
    where b.owner_id = v_uid
      and b.archived_at is null
      and c.archived_at is null
  ) sub;

  -- Purchase cooldowns (Regla 48 h)
  select pg_catalog.jsonb_build_object(
    'waiting_count', count(*) filter (where pc.decision = 'waiting')::integer,
    'ready_count', count(*) filter (where pc.decision = 'waiting' and pc.unlocks_at <= pg_catalog.now())::integer,
    'skipped_count', count(*) filter (where pc.decision = 'skipped')::integer,
    'saved_total_bob', pg_catalog.round(coalesce(sum(pc.est_amount_bob) filter (where pc.decision = 'skipped'), 0), 2),
    'bought_count', count(*) filter (where pc.decision = 'bought')::integer,
    'bought_total_bob', pg_catalog.round(coalesce(sum(pc.est_amount_bob) filter (where pc.decision = 'bought'), 0), 2)
  )
  into v_cooldown_summary
  from public.purchase_cooldowns pc
  where pc.owner_id = v_uid;

  -- Active subscriptions summary
  select pg_catalog.jsonb_build_object(
    'active_count', count(*)::integer,
    'monthly_equivalent_bob', pg_catalog.round(coalesce(sum(
      (case when pg_catalog.btrim(s.currency) = 'USD' then s.amount * v_usd_rate else s.amount end)
      * (case s.cycle when 'weekly' then 4.3333 when 'yearly' then 0.083333 else 1 end)
    ), 0), 2),
    'next_due', (
      select pg_catalog.jsonb_build_object(
        'id', ns.id,
        'name', ns.name,
        'next_charge_on', ns.next_charge_on,
        'amount', ns.amount,
        'currency', pg_catalog.btrim(ns.currency)
      )
      from public.subscriptions ns
      where ns.owner_id = v_uid
        and ns.archived_at is null
        and ns.is_active = true
      order by ns.next_charge_on asc
      limit 1
    )
  )
  into v_subscriptions_summary
  from public.subscriptions s
  where s.owner_id = v_uid
    and s.archived_at is null
    and s.is_active = true;

  -- Ventures summary
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', v.id,
        'name', v.name,
        'stage', v.stage,
        'description', v.description,
        'board_id', v.board_id,
        'income_bob', pg_catalog.round(coalesce((
          select sum(t.amount_bob) from public.transactions t
          where t.owner_id = v_uid and t.archived_at is null and t.venture_id = v.id and t.kind = 'income'
        ), 0), 2),
        'expense_bob', pg_catalog.round(coalesce((
          select sum(t.amount_bob) from public.transactions t
          where t.owner_id = v_uid and t.archived_at is null and t.venture_id = v.id and t.kind = 'expense'
        ), 0), 2),
        'month_income_bob', pg_catalog.round(coalesce((
          select sum(t.amount_bob) from public.transactions t
          where t.owner_id = v_uid and t.archived_at is null and t.venture_id = v.id and t.kind = 'income'
            and t.local_date between v_month_start and v_month_end
        ), 0), 2),
        'month_expense_bob', pg_catalog.round(coalesce((
          select sum(t.amount_bob) from public.transactions t
          where t.owner_id = v_uid and t.archived_at is null and t.venture_id = v.id and t.kind = 'expense'
            and t.local_date between v_month_start and v_month_end
        ), 0), 2)
      ) order by v.created_at asc
    ),
    '[]'::jsonb
  )
  into v_venture_summary
  from public.ventures v
  where v.owner_id = v_uid and v.archived_at is null;

  return pg_catalog.jsonb_build_object(
    'reference_date', p_reference_date,
    'default_usd_bob_rate', v_usd_rate,
    'today', v_today,
    'week', v_week,
    'month', v_month,
    'by_category_month', v_by_category,
    'daily_trend', v_daily_trend,
    'weekly_trend', v_weekly_trend,
    'monthly_trend', v_monthly_trend,
    'account_balances', v_account_balances,
    'budget_progress', v_budget_progress,
    'cooldown_summary', v_cooldown_summary,
    'subscriptions_summary', v_subscriptions_summary,
    'venture_summary', v_venture_summary
  );
end;
$$;

revoke all on function public.money_overview(date) from public;
grant execute on function public.money_overview(date) to authenticated;

-- ---------------------------------------------------------------------------
-- 10. Update public.today_overview(p_local_date) — adds money_today
-- Keeps 100% of existing F1 + F3 fields intact (single aggregated query for /hoy).
-- ---------------------------------------------------------------------------
create or replace function public.today_overview(p_local_date date)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid text;
  v_profile public.profiles;
  v_categories jsonb;
  v_active_cycle jsonb;
  v_cycle_goals jsonb := '[]'::jsonb;
  v_agenda jsonb;
  v_habits jsonb;
  v_habit_logs jsonb;
  v_streaks jsonb;
  v_tasks jsonb;
  v_checkin jsonb;
  v_score jsonb;
  v_heatmap jsonb;
  v_fitness_today jsonb;
  v_fitness_week jsonb;
  v_money_today jsonb;
  v_month_start date;
  v_week_starts_on integer := 1;
  v_week_start date;
  v_weekly_target integer := 5;
  v_week_sessions integer := 0;
  v_weekly_streak integer := 0;
  v_streak_open boolean := true;
  v_wk date;
  v_wk_count integer;
  v_isodow smallint;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select * into v_profile from public.profiles where owner_id = v_uid;
  if not found then
    v_profile := public.ensure_core_bootstrap('');
  end if;

  v_isodow := extract(isodow from p_local_date)::smallint;
  v_week_starts_on := case when v_profile.week_starts_on in (1, 7) then v_profile.week_starts_on else 1 end;
  v_week_start := p_local_date - ((v_isodow::integer - v_week_starts_on + 7) % 7);
  v_month_start := pg_catalog.date_trunc('month', p_local_date::timestamp)::date;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(c) order by c.position asc), '[]'::jsonb)
  into v_categories
  from public.life_categories c
  where c.owner_id = v_uid and c.archived_at is null;

  select pg_catalog.to_jsonb(cy)
  into v_active_cycle
  from public.cycles cy
  where cy.owner_id = v_uid and cy.status = 'active' and cy.archived_at is null
  order by cy.starts_on desc, cy.created_at desc
  limit 1;

  if v_active_cycle is not null then
    select coalesce(pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', g.id,
        'cycle_id', g.cycle_id,
        'title', g.title,
        'category_id', g.category_id,
        'category_slug', cat.slug,
        'category_icon', cat.icon,
        'category_color_token', cat.color_token,
        'priority', g.priority,
        'progress_pct', g.progress_pct,
        'notes', g.notes
      ) order by g.priority asc, g.created_at asc
    ), '[]'::jsonb)
    into v_cycle_goals
    from public.cycle_goals g
    left join public.life_categories cat
      on cat.id = g.category_id and cat.owner_id = v_uid
    where g.owner_id = v_uid and g.cycle_id = (v_active_cycle->>'id')::uuid;
  end if;

  v_agenda := public.agenda_range(p_local_date, p_local_date);

  select coalesce(pg_catalog.jsonb_agg(
    pg_catalog.jsonb_build_object(
      'id', h.id,
      'name', h.name,
      'category_id', h.category_id,
      'category_slug', cat.slug,
      'category_icon', cat.icon,
      'category_color_token', cat.color_token,
      'polarity', h.polarity,
      'kind', h.kind,
      'target_value', h.target_value,
      'unit', h.unit,
      'weekdays', h.weekdays,
      'points_weight', h.points_weight,
      'start_date', h.start_date,
      'position', h.position
    ) order by h.polarity asc, h.position asc, h.created_at asc
  ), '[]'::jsonb)
  into v_habits
  from public.habits h
  left join public.life_categories cat
    on cat.id = h.category_id and cat.owner_id = v_uid
  where h.owner_id = v_uid
    and h.archived_at is null
    and h.start_date <= p_local_date
    and v_isodow = any(h.weekdays);

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(l)), '[]'::jsonb)
  into v_habit_logs
  from public.habit_logs l
  where l.owner_id = v_uid and l.local_date = p_local_date;

  v_streaks := public.habit_streaks(p_local_date);

  select coalesce(pg_catalog.jsonb_agg(
    pg_catalog.jsonb_build_object(
      'id', t.id,
      'board_id', t.board_id,
      'column_id', t.column_id,
      'column_name', col.name,
      'column_is_done', col.is_done,
      'cycle_goal_id', t.cycle_goal_id,
      'category_id', t.category_id,
      'category_slug', cat.slug,
      'category_icon', cat.icon,
      'category_color_token', cat.color_token,
      'title', t.title,
      'priority', t.priority,
      'planned_date', t.planned_date,
      'estimate_min', t.estimate_min,
      'completed_at', t.completed_at
    ) order by (t.completed_at is not null) asc, t.planned_date asc, t.priority asc, t.position asc
  ), '[]'::jsonb)
  into v_tasks
  from public.tasks t
  join public.board_columns col
    on col.id = t.column_id and col.owner_id = v_uid
  left join public.life_categories cat
    on cat.id = t.category_id and cat.owner_id = v_uid
  where t.owner_id = v_uid
    and t.archived_at is null
    and (
      t.planned_date = p_local_date
      or (t.planned_date < p_local_date and t.completed_at is null)
    );

  select pg_catalog.to_jsonb(dc)
  into v_checkin
  from public.daily_checkins dc
  where dc.owner_id = v_uid and dc.local_date = p_local_date;

  v_score := public.daily_score_breakdown(p_local_date);

  select coalesce(pg_catalog.jsonb_agg(
    pg_catalog.jsonb_build_object(
      'local_date', dc.local_date,
      'score', dc.score
    ) order by dc.local_date asc
  ), '[]'::jsonb)
  into v_heatmap
  from public.daily_checkins dc
  where dc.owner_id = v_uid
    and dc.local_date between (p_local_date - 59) and p_local_date;

  -- Fitness summary for today + current weekly streak
  select pg_catalog.jsonb_build_object(
    'sessions_count', count(*)::integer,
    'total_sets', coalesce(sum(ws.total_sets), 0)::integer,
    'total_volume_kg', coalesce(sum(ws.total_volume_kg), 0)::numeric(12, 2),
    'total_duration_s', coalesce(sum(ws.duration_s), 0)::integer,
    'sessions', coalesce(
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'id', ws.id,
          'kind', ws.kind,
          'title', ws.title,
          'total_sets', ws.total_sets,
          'total_volume_kg', ws.total_volume_kg,
          'duration_s', ws.duration_s
        ) order by ws.started_at asc
      ),
      '[]'::jsonb
    )
  )
  into v_fitness_today
  from public.workout_sessions ws
  where ws.owner_id = v_uid
    and ws.archived_at is null
    and ws.local_date = p_local_date;

  select greatest(1, pg_catalog.ceil(g.target_value)::integer)
  into v_weekly_target
  from public.fitness_goals g
  where g.owner_id = v_uid
    and g.archived_at is null
    and g.is_active = true
    and g.metric = 'sessions_per_week'
  order by g.created_at desc
  limit 1;

  if not found then
    v_weekly_target := 5;
  end if;

  select count(*)::integer into v_week_sessions
  from public.workout_sessions ws
  where ws.owner_id = v_uid
    and ws.archived_at is null
    and ws.local_date between v_week_start and (v_week_start + 6);

  for v_wk in
    select (v_week_start - (i * 7))::date
    from pg_catalog.generate_series(0, 51) as i
  loop
    exit when not v_streak_open;

    select count(*)::integer into v_wk_count
    from public.workout_sessions ws
    where ws.owner_id = v_uid
      and ws.archived_at is null
      and ws.local_date between v_wk and (v_wk + 6);

    if v_wk_count >= v_weekly_target then
      v_weekly_streak := v_weekly_streak + 1;
    elsif v_wk = v_week_start then
      null;
    else
      v_streak_open := false;
    end if;
  end loop;

  v_fitness_week := pg_catalog.jsonb_build_object(
    'week_sessions', v_week_sessions,
    'weekly_target', v_weekly_target,
    'weekly_streak', v_weekly_streak
  );

  -- Money summary for today + current month + ready 48h cooldowns
  select pg_catalog.jsonb_build_object(
    'expense_bob', pg_catalog.round(coalesce((
      select sum(t.amount_bob) from public.transactions t
      where t.owner_id = v_uid and t.archived_at is null and t.kind = 'expense' and t.local_date = p_local_date
    ), 0), 2),
    'income_bob', pg_catalog.round(coalesce((
      select sum(t.amount_bob) from public.transactions t
      where t.owner_id = v_uid and t.archived_at is null and t.kind = 'income' and t.local_date = p_local_date
    ), 0), 2),
    'tx_count', coalesce((
      select count(*)::integer from public.transactions t
      where t.owner_id = v_uid and t.archived_at is null and t.local_date = p_local_date
    ), 0),
    'month_expense_bob', pg_catalog.round(coalesce((
      select sum(t.amount_bob) from public.transactions t
      where t.owner_id = v_uid and t.archived_at is null and t.kind = 'expense'
        and t.local_date between v_month_start and p_local_date
    ), 0), 2),
    'cooldowns_ready_count', coalesce((
      select count(*)::integer from public.purchase_cooldowns pc
      where pc.owner_id = v_uid and pc.decision = 'waiting' and pc.unlocks_at <= pg_catalog.now()
    ), 0)
  )
  into v_money_today;

  return pg_catalog.jsonb_build_object(
    'local_date', p_local_date,
    'profile', pg_catalog.to_jsonb(v_profile),
    'categories', v_categories,
    'active_cycle', v_active_cycle,
    'cycle_goals', v_cycle_goals,
    'agenda_blocks', v_agenda,
    'habits', v_habits,
    'habit_logs_today', v_habit_logs,
    'habit_streaks', v_streaks,
    'tasks_today', v_tasks,
    'checkin', v_checkin,
    'score', v_score,
    'heatmap', v_heatmap,
    'fitness_today', v_fitness_today,
    'fitness_week', v_fitness_week,
    'money_today', v_money_today
  );
end;
$$;

revoke all on function public.today_overview(date) from public;
grant execute on function public.today_overview(date) to authenticated;
