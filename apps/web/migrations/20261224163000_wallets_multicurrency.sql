-- Multi-currency Wallets (BOB / USD) & exact frozen transfer amounts:
--   1. Add public.transactions.transfer_amount (nullable, transfer-only)
--   2. Enable track_balance = true by default and on existing active wallets
--   3. Update ensure_money_bootstrap() to seed wallets with track_balance = true
--   4. Update money_overview(date) to compute exact isolated live balances,
--      month_delta and tx_count per wallet using frozen transfer_amount & tx rates
--
-- Security: SECURITY INVOKER, search_path = '', zero anon grants.
-- NOTE: Never qualify extract(...) as pg_catalog.extract(...) in PostgreSQL.

-- ---------------------------------------------------------------------------
-- 1. public.transactions.transfer_amount
-- ---------------------------------------------------------------------------
alter table public.transactions
  add column transfer_amount numeric(14, 2)
    check (transfer_amount is null or (transfer_amount > 0 and transfer_amount <= 999999999));

alter table public.transactions
  add constraint transactions_transfer_amount_kind_valid
    check (kind = 'transfer' or transfer_amount is null);

-- ---------------------------------------------------------------------------
-- 2. Enable track_balance by default and on existing active wallets
-- ---------------------------------------------------------------------------
alter table public.accounts alter column track_balance set default true;

update public.accounts
set track_balance = true
where archived_at is null
  and track_balance = false;

-- ---------------------------------------------------------------------------
-- 3. RPC: public.ensure_money_bootstrap()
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
      (v_owner, 'Efectivo', 'cash', 'BOB', true, 0, 0),
      (v_owner, 'Banco / QR', 'bank', 'BOB', true, 0, 1),
      (v_owner, 'Tarjeta USD', 'card', 'USD', true, 0, 2);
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
-- 4. RPC: public.money_overview(p_reference_date date)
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

  -- Wallets with exact isolated live balance, month delta and tx count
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
                    case
                      when pg_catalog.btrim(t.currency) = pg_catalog.btrim(a.currency) then t.amount
                      when pg_catalog.btrim(a.currency) = 'BOB' then t.amount_bob
                      else t.amount_bob / (case when t.exchange_rate > 0 and t.exchange_rate <> 1 then t.exchange_rate else v_usd_rate end)
                    end
                  when t.kind = 'expense' and t.account_id = a.id then
                    -1 * (case
                      when pg_catalog.btrim(t.currency) = pg_catalog.btrim(a.currency) then t.amount
                      when pg_catalog.btrim(a.currency) = 'BOB' then t.amount_bob
                      else t.amount_bob / (case when t.exchange_rate > 0 and t.exchange_rate <> 1 then t.exchange_rate else v_usd_rate end)
                    end)
                  when t.kind = 'transfer' and t.account_id = a.id then
                    -1 * (case
                      when pg_catalog.btrim(t.currency) = pg_catalog.btrim(a.currency) then t.amount
                      when pg_catalog.btrim(a.currency) = 'BOB' then t.amount_bob
                      else t.amount_bob / (case when t.exchange_rate > 0 and t.exchange_rate <> 1 then t.exchange_rate else v_usd_rate end)
                    end)
                  when t.kind = 'transfer' and t.transfer_account_id = a.id then
                    case
                      when t.transfer_amount is not null then t.transfer_amount
                      when pg_catalog.btrim(t.currency) = pg_catalog.btrim(a.currency) then t.amount
                      when pg_catalog.btrim(a.currency) = 'BOB' then t.amount_bob
                      else t.amount_bob / (case when t.exchange_rate > 0 and t.exchange_rate <> 1 then t.exchange_rate else v_usd_rate end)
                    end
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
        end,
        'tx_count', coalesce((
          select count(*)::integer
          from public.transactions t
          where t.owner_id = v_uid
            and t.archived_at is null
            and (t.account_id = a.id or t.transfer_account_id = a.id)
        ), 0),
        'month_delta', case
          when a.track_balance then pg_catalog.round(
            coalesce((
              select sum(
                case
                  when t.kind = 'income' and t.account_id = a.id then
                    case
                      when pg_catalog.btrim(t.currency) = pg_catalog.btrim(a.currency) then t.amount
                      when pg_catalog.btrim(a.currency) = 'BOB' then t.amount_bob
                      else t.amount_bob / (case when t.exchange_rate > 0 and t.exchange_rate <> 1 then t.exchange_rate else v_usd_rate end)
                    end
                  when t.kind = 'expense' and t.account_id = a.id then
                    -1 * (case
                      when pg_catalog.btrim(t.currency) = pg_catalog.btrim(a.currency) then t.amount
                      when pg_catalog.btrim(a.currency) = 'BOB' then t.amount_bob
                      else t.amount_bob / (case when t.exchange_rate > 0 and t.exchange_rate <> 1 then t.exchange_rate else v_usd_rate end)
                    end)
                  when t.kind = 'transfer' and t.account_id = a.id then
                    -1 * (case
                      when pg_catalog.btrim(t.currency) = pg_catalog.btrim(a.currency) then t.amount
                      when pg_catalog.btrim(a.currency) = 'BOB' then t.amount_bob
                      else t.amount_bob / (case when t.exchange_rate > 0 and t.exchange_rate <> 1 then t.exchange_rate else v_usd_rate end)
                    end)
                  when t.kind = 'transfer' and t.transfer_account_id = a.id then
                    case
                      when t.transfer_amount is not null then t.transfer_amount
                      when pg_catalog.btrim(t.currency) = pg_catalog.btrim(a.currency) then t.amount
                      when pg_catalog.btrim(a.currency) = 'BOB' then t.amount_bob
                      else t.amount_bob / (case when t.exchange_rate > 0 and t.exchange_rate <> 1 then t.exchange_rate else v_usd_rate end)
                    end
                  else 0
                end
              )
              from public.transactions t
              where t.owner_id = v_uid
                and t.archived_at is null
                and t.local_date between v_month_start and v_month_end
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
