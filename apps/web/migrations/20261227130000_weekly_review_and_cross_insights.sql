-- F7.2 Weekly Review & Cross-Module Insights schema:
-- + RPCs:
--   public.cross_module_overview(date, integer)  [authenticated, SECURITY INVOKER]
--   public.digest_run_snapshot(text, date)       [service_role ONLY, SECURITY INVOKER]
--
-- Security:
--   - Zero anon grants.
--   - digest_run_snapshot is revoked from public, anon, and authenticated; granted only to service_role.
--   - search_path = '' on both functions; all tables schema-qualified.
-- NOTE: Never qualify extract(...), coalesce(...), greatest(...), or least(...) with pg_catalog.

-- ---------------------------------------------------------------------------
-- 1. public.cross_module_overview(p_reference_date, p_days)
-- ---------------------------------------------------------------------------
create or replace function public.cross_module_overview(
  p_reference_date date,
  p_days integer default 30
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_uid text := auth.uid();
  v_tz text := 'America/La_Paz';
  v_ai_enabled boolean := true;
  v_water_target integer := 3000;
  v_clean_meals_target integer := 3;
  v_days integer;
  v_from date;
  v_week_start date;
  v_prev_week_start date;
  v_prev_week_end date;
  v_weeks_from date;
  v_daily_series jsonb;
  v_weekly_series jsonb;
  v_active_cycle jsonb;
  v_cycle_id uuid;
  v_cycle_goals jsonb;
  v_wins jsonb;
  v_habits_perf jsonb;
  v_weekly_review jsonb;
  v_weekly_journal_id uuid;
  v_weekly_journal_exists boolean := false;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  v_days := greatest(7, least(90, coalesce(p_days, 30)));
  v_from := p_reference_date - (v_days - 1);
  v_week_start := p_reference_date - 6;
  v_prev_week_end := p_reference_date - 7;
  v_prev_week_start := p_reference_date - 13;
  v_weeks_from := pg_catalog.date_trunc('week', p_reference_date::timestamp)::date - 77;

  select
    coalesce(nullif(pg_catalog.btrim(p.timezone), ''), 'America/La_Paz'),
    coalesce(p.ai_enabled, true)
  into v_tz, v_ai_enabled
  from public.profiles p
  where p.owner_id = v_uid;

  select
    coalesce(dp.water_ml_target, 3000),
    greatest(1, least(10, coalesce((dp.rules->>'clean_meals_target')::integer, 3)))
  into v_water_target, v_clean_meals_target
  from public.diet_plans dp
  where dp.owner_id = v_uid
    and dp.is_active = true
    and dp.archived_at is null
  order by dp.created_at desc
  limit 1;

  v_water_target := coalesce(v_water_target, 3000);
  v_clean_meals_target := coalesce(v_clean_meals_target, 3);

  -- Daily series across requested range (7..90 days)
  with days as (
    select d::date as local_date
    from pg_catalog.generate_series(v_from::timestamp, p_reference_date::timestamp, interval '1 day') as d
  ),
  checkins as (
    select c.local_date, c.score, c.mood, c.energy, c.sleep_hours
    from public.daily_checkins c
    where c.owner_id = v_uid
      and c.local_date between v_from and p_reference_date
  ),
  workouts as (
    select
      w.local_date,
      count(*)::integer as workout_sessions,
      pg_catalog.round(coalesce(sum(w.total_volume_kg), 0), 1) as workout_volume_kg,
      pg_catalog.round(coalesce(sum(w.duration_s), 0) / 60.0)::integer as workout_minutes
    from public.workout_sessions w
    where w.owner_id = v_uid
      and w.archived_at is null
      and w.local_date between v_from and p_reference_date
    group by w.local_date
  ),
  meals as (
    select
      m.local_date,
      count(*) filter (where m.is_clean_meal = true)::integer as clean_meals,
      count(*)::integer as total_meals
    from public.meal_logs m
    where m.owner_id = v_uid
      and m.local_date between v_from and p_reference_date
    group by m.local_date
  ),
  water as (
    select
      wl.local_date,
      coalesce(sum(wl.amount_ml), 0)::integer as water_ml
    from public.water_logs wl
    where wl.owner_id = v_uid
      and wl.local_date between v_from and p_reference_date
    group by wl.local_date
  ),
  reading as (
    select
      rs.local_date,
      coalesce(sum(rs.minutes), 0)::integer as reading_minutes,
      coalesce(sum(rs.pages_read), 0)::integer as reading_pages
    from public.reading_sessions rs
    where rs.owner_id = v_uid
      and rs.local_date between v_from and p_reference_date
    group by rs.local_date
  ),
  meditation as (
    select
      ms.local_date,
      coalesce(sum(ms.minutes), 0)::integer as meditation_minutes
    from public.meditation_sessions ms
    where ms.owner_id = v_uid
      and ms.local_date between v_from and p_reference_date
    group by ms.local_date
  ),
  habits_d as (
    select
      hl.local_date,
      count(*) filter (where hl.status = 'done')::integer as habits_done,
      count(*) filter (where hl.status = 'relapsed')::integer as habits_relapsed
    from public.habit_logs hl
    where hl.owner_id = v_uid
      and hl.local_date between v_from and p_reference_date
    group by hl.local_date
  ),
  tx as (
    select
      t.local_date,
      pg_catalog.round(coalesce(sum(t.amount_bob) filter (where t.kind = 'expense'), 0), 2) as expense_bob,
      pg_catalog.round(coalesce(sum(t.amount_bob) filter (where t.kind = 'income'), 0), 2) as income_bob
    from public.transactions t
    where t.owner_id = v_uid
      and t.archived_at is null
      and t.local_date between v_from and p_reference_date
    group by t.local_date
  ),
  cooldowns as (
    select
      (coalesce(pc.decided_at, pc.created_at) at time zone v_tz)::date as local_date,
      pg_catalog.round(coalesce(sum(pc.est_amount_bob), 0), 2) as cooldown_saved_bob
    from public.purchase_cooldowns pc
    where pc.owner_id = v_uid
      and pc.decision = 'skipped'
      and (coalesce(pc.decided_at, pc.created_at) at time zone v_tz)::date between v_from and p_reference_date
    group by 1
  )
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'local_date', d.local_date,
        'score', c.score,
        'mood', c.mood,
        'energy', c.energy,
        'sleep_hours', c.sleep_hours,
        'workout_sessions', coalesce(w.workout_sessions, 0),
        'workout_volume_kg', coalesce(w.workout_volume_kg, 0),
        'workout_minutes', coalesce(w.workout_minutes, 0),
        'clean_meals', coalesce(m.clean_meals, 0),
        'total_meals', coalesce(m.total_meals, 0),
        'water_ml', coalesce(wl.water_ml, 0),
        'reading_minutes', coalesce(r.reading_minutes, 0),
        'reading_pages', coalesce(r.reading_pages, 0),
        'meditation_minutes', coalesce(med.meditation_minutes, 0),
        'habits_done', coalesce(hd.habits_done, 0),
        'habits_relapsed', coalesce(hd.habits_relapsed, 0),
        'expense_bob', coalesce(tx.expense_bob, 0),
        'income_bob', coalesce(tx.income_bob, 0),
        'cooldown_saved_bob', coalesce(cd.cooldown_saved_bob, 0)
      )
      order by d.local_date asc
    ),
    '[]'::jsonb
  )
  into v_daily_series
  from days d
  left join checkins c on c.local_date = d.local_date
  left join workouts w on w.local_date = d.local_date
  left join meals m on m.local_date = d.local_date
  left join water wl on wl.local_date = d.local_date
  left join reading r on r.local_date = d.local_date
  left join meditation med on med.local_date = d.local_date
  left join habits_d hd on hd.local_date = d.local_date
  left join tx on tx.local_date = d.local_date
  left join cooldowns cd on cd.local_date = d.local_date;

  -- Weekly series across 12 ISO weeks (Monday start)
  with weeks as (
    select w::date as week_start
    from pg_catalog.generate_series(
      v_weeks_from::timestamp,
      pg_catalog.date_trunc('week', p_reference_date::timestamp),
      interval '1 week'
    ) as w
  ),
  w_checkins as (
    select
      pg_catalog.date_trunc('week', c.local_date::timestamp)::date as week_start,
      pg_catalog.round(avg(c.score), 1) as avg_score,
      pg_catalog.round(avg(c.sleep_hours), 1) as avg_sleep_hours
    from public.daily_checkins c
    where c.owner_id = v_uid
      and c.local_date between v_weeks_from and p_reference_date
    group by 1
  ),
  w_workouts as (
    select
      pg_catalog.date_trunc('week', w.local_date::timestamp)::date as week_start,
      count(*)::integer as workout_sessions,
      pg_catalog.round(coalesce(sum(w.total_volume_kg), 0), 1) as workout_volume_kg
    from public.workout_sessions w
    where w.owner_id = v_uid
      and w.archived_at is null
      and w.local_date between v_weeks_from and p_reference_date
    group by 1
  ),
  w_meals as (
    select
      pg_catalog.date_trunc('week', m.local_date::timestamp)::date as week_start,
      count(*) filter (where m.is_clean_meal = true)::integer as clean_meals
    from public.meal_logs m
    where m.owner_id = v_uid
      and m.local_date between v_weeks_from and p_reference_date
    group by 1
  ),
  w_water_daily as (
    select
      wl.local_date,
      pg_catalog.date_trunc('week', wl.local_date::timestamp)::date as week_start,
      sum(wl.amount_ml)::numeric as day_ml
    from public.water_logs wl
    where wl.owner_id = v_uid
      and wl.local_date between v_weeks_from and p_reference_date
    group by 1, 2
  ),
  w_water as (
    select week_start, pg_catalog.round(avg(day_ml))::integer as avg_water_ml
    from w_water_daily
    group by week_start
  ),
  w_mind as (
    select week_start, sum(mins)::integer as mind_minutes
    from (
      select pg_catalog.date_trunc('week', rs.local_date::timestamp)::date as week_start, rs.minutes::integer as mins
      from public.reading_sessions rs
      where rs.owner_id = v_uid and rs.local_date between v_weeks_from and p_reference_date
      union all
      select pg_catalog.date_trunc('week', ms.local_date::timestamp)::date as week_start, ms.minutes::integer as mins
      from public.meditation_sessions ms
      where ms.owner_id = v_uid and ms.local_date between v_weeks_from and p_reference_date
    ) u
    group by week_start
  ),
  w_tx as (
    select
      pg_catalog.date_trunc('week', t.local_date::timestamp)::date as week_start,
      pg_catalog.round(coalesce(sum(t.amount_bob) filter (where t.kind = 'expense'), 0), 2) as expense_bob,
      pg_catalog.round(coalesce(sum(t.amount_bob) filter (where t.kind = 'income'), 0), 2) as income_bob
    from public.transactions t
    where t.owner_id = v_uid
      and t.archived_at is null
      and t.local_date between v_weeks_from and p_reference_date
    group by 1
  ),
  w_cd as (
    select
      pg_catalog.date_trunc('week', (coalesce(pc.decided_at, pc.created_at) at time zone v_tz)::date::timestamp)::date as week_start,
      pg_catalog.round(coalesce(sum(pc.est_amount_bob), 0), 2) as cooldown_saved_bob
    from public.purchase_cooldowns pc
    where pc.owner_id = v_uid
      and pc.decision = 'skipped'
      and (coalesce(pc.decided_at, pc.created_at) at time zone v_tz)::date between v_weeks_from and p_reference_date
    group by 1
  )
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'week_start', wk.week_start,
        'avg_score', wc.avg_score,
        'avg_sleep_hours', wc.avg_sleep_hours,
        'workout_sessions', coalesce(ww.workout_sessions, 0),
        'workout_volume_kg', coalesce(ww.workout_volume_kg, 0),
        'clean_meals', coalesce(wm.clean_meals, 0),
        'avg_water_ml', coalesce(wwl.avg_water_ml, 0),
        'mind_minutes', coalesce(wmi.mind_minutes, 0),
        'expense_bob', coalesce(wt.expense_bob, 0),
        'income_bob', coalesce(wt.income_bob, 0),
        'cooldown_saved_bob', coalesce(wc2.cooldown_saved_bob, 0)
      )
      order by wk.week_start asc
    ),
    '[]'::jsonb
  )
  into v_weekly_series
  from weeks wk
  left join w_checkins wc on wc.week_start = wk.week_start
  left join w_workouts ww on ww.week_start = wk.week_start
  left join w_meals wm on wm.week_start = wk.week_start
  left join w_water wwl on wwl.week_start = wk.week_start
  left join w_mind wmi on wmi.week_start = wk.week_start
  left join w_tx wt on wt.week_start = wk.week_start
  left join w_cd wc2 on wc2.week_start = wk.week_start;

  -- Active cycle & Top 3 goals
  select
    c.id,
    pg_catalog.jsonb_build_object(
      'id', c.id,
      'name', c.name,
      'starts_on', c.starts_on,
      'ends_on', c.ends_on
    )
  into v_cycle_id, v_active_cycle
  from public.cycles c
  where c.owner_id = v_uid
    and c.status = 'active'
    and c.archived_at is null
  order by c.starts_on desc
  limit 1;

  if v_cycle_id is not null then
    select coalesce(
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'id', g.id,
          'title', g.title,
          'priority', g.priority,
          'progress_pct', g.progress_pct
        )
        order by g.priority asc, g.created_at asc
      ),
      '[]'::jsonb
    )
    into v_cycle_goals
    from public.cycle_goals g
    where g.owner_id = v_uid
      and g.cycle_id = v_cycle_id;
  else
    v_cycle_goals := '[]'::jsonb;
  end if;

  -- Wins & improvements notes from last 7 days check-ins
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'local_date', c.local_date,
        'wins_note', c.wins_note,
        'improve_note', c.improve_note,
        'score', c.score
      )
      order by c.local_date desc
    ),
    '[]'::jsonb
  )
  into v_wins
  from public.daily_checkins c
  where c.owner_id = v_uid
    and c.local_date between v_week_start and p_reference_date
    and (pg_catalog.btrim(c.wins_note) <> '' or pg_catalog.btrim(c.improve_note) <> '');

  -- Habit performance (last 7 days + current streak from habit_streaks)
  with streak_rows as (
    select
      (s->>'habit_id')::uuid as habit_id,
      coalesce((s->>'current_streak')::integer, 0) as current_streak
    from pg_catalog.jsonb_array_elements(public.habit_streaks(p_reference_date)) as s
  ),
  week_days as (
    select d::date as d, extract(isodow from d)::smallint as dow
    from pg_catalog.generate_series(v_week_start::timestamp, p_reference_date::timestamp, interval '1 day') as d
  ),
  h_stats as (
    select
      h.id,
      h.name,
      h.polarity,
      h.position,
      (
        select count(*)::integer
        from week_days wd
        where wd.dow = any(h.weekdays)
          and wd.d >= h.start_date
      ) as expected_7d,
      (
        select count(*)::integer
        from public.habit_logs hl
        where hl.owner_id = v_uid
          and hl.habit_id = h.id
          and hl.local_date between v_week_start and p_reference_date
          and hl.status = 'done'
      ) as done_7d,
      (
        select count(*)::integer
        from public.habit_logs hl
        where hl.owner_id = v_uid
          and hl.habit_id = h.id
          and hl.local_date between v_week_start and p_reference_date
          and hl.status = 'relapsed'
      ) as relapsed_7d,
      coalesce(sr.current_streak, 0) as current_streak
    from public.habits h
    left join streak_rows sr on sr.habit_id = h.id
    where h.owner_id = v_uid
      and h.archived_at is null
  )
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', hs.id,
        'name', hs.name,
        'polarity', hs.polarity,
        'done_7d', hs.done_7d,
        'relapsed_7d', hs.relapsed_7d,
        'expected_7d', hs.expected_7d,
        'rate_7d', case
          when hs.expected_7d > 0 then least(100, pg_catalog.round((hs.done_7d::numeric / hs.expected_7d::numeric) * 100)::integer)
          else 0
        end,
        'current_streak', hs.current_streak
      )
      order by
        case
          when hs.expected_7d > 0 then (hs.done_7d::numeric / hs.expected_7d::numeric)
          else 0
        end desc,
        hs.position asc
    ),
    '[]'::jsonb
  )
  into v_habits_perf
  from h_stats hs;

  -- Check if weekly review journal entry already exists in current 7d window
  select je.id
  into v_weekly_journal_id
  from public.journal_entries je
  where je.owner_id = v_uid
    and je.archived_at is null
    and je.template_kind = 'weekly_review'
    and je.local_date between v_week_start and p_reference_date
  order by je.local_date desc, je.created_at desc
  limit 1;

  v_weekly_journal_exists := (v_weekly_journal_id is not null);

  -- Assemble weekly_review summary object
  select pg_catalog.jsonb_build_object(
    'avg_score', (
      select pg_catalog.round(avg(c.score), 1)
      from public.daily_checkins c
      where c.owner_id = v_uid and c.local_date between v_week_start and p_reference_date
    ),
    'prev_avg_score', (
      select pg_catalog.round(avg(c.score), 1)
      from public.daily_checkins c
      where c.owner_id = v_uid and c.local_date between v_prev_week_start and v_prev_week_end
    ),
    'checkins_count', (
      select count(*)::integer
      from public.daily_checkins c
      where c.owner_id = v_uid and c.local_date between v_week_start and p_reference_date
    ),
    'avg_sleep_hours', (
      select pg_catalog.round(avg(c.sleep_hours), 1)
      from public.daily_checkins c
      where c.owner_id = v_uid and c.local_date between v_week_start and p_reference_date and c.sleep_hours is not null
    ),
    'avg_energy', (
      select pg_catalog.round(avg(c.energy), 1)
      from public.daily_checkins c
      where c.owner_id = v_uid and c.local_date between v_week_start and p_reference_date and c.energy is not null
    ),
    'avg_mood', (
      select pg_catalog.round(avg(c.mood), 1)
      from public.daily_checkins c
      where c.owner_id = v_uid and c.local_date between v_week_start and p_reference_date and c.mood is not null
    ),
    'workout_sessions', (
      select count(*)::integer
      from public.workout_sessions w
      where w.owner_id = v_uid and w.archived_at is null and w.local_date between v_week_start and p_reference_date
    ),
    'prev_workout_sessions', (
      select count(*)::integer
      from public.workout_sessions w
      where w.owner_id = v_uid and w.archived_at is null and w.local_date between v_prev_week_start and v_prev_week_end
    ),
    'workout_volume_kg', (
      select pg_catalog.round(coalesce(sum(w.total_volume_kg), 0), 1)
      from public.workout_sessions w
      where w.owner_id = v_uid and w.archived_at is null and w.local_date between v_week_start and p_reference_date
    ),
    'workout_minutes', (
      select pg_catalog.round(coalesce(sum(w.duration_s), 0) / 60.0)::integer
      from public.workout_sessions w
      where w.owner_id = v_uid and w.archived_at is null and w.local_date between v_week_start and p_reference_date
    ),
    'clean_meals_total', (
      select count(*) filter (where m.is_clean_meal = true)::integer
      from public.meal_logs m
      where m.owner_id = v_uid and m.local_date between v_week_start and p_reference_date
    ),
    'clean_days_count', (
      select count(*)::integer
      from (
        select m.local_date
        from public.meal_logs m
        where m.owner_id = v_uid and m.local_date between v_week_start and p_reference_date and m.is_clean_meal = true
        group by m.local_date
        having count(*) >= v_clean_meals_target
      ) cd
    ),
    'avg_water_ml', (
      select coalesce(pg_catalog.round(avg(day_ml))::integer, 0)
      from (
        select wl.local_date, sum(wl.amount_ml)::numeric as day_ml
        from public.water_logs wl
        where wl.owner_id = v_uid and wl.local_date between v_week_start and p_reference_date
        group by wl.local_date
      ) wd
    ),
    'water_target_ml', v_water_target,
    'clean_meals_target', v_clean_meals_target,
    'reading_minutes', (
      select coalesce(sum(rs.minutes), 0)::integer
      from public.reading_sessions rs
      where rs.owner_id = v_uid and rs.local_date between v_week_start and p_reference_date
    ),
    'reading_pages', (
      select coalesce(sum(rs.pages_read), 0)::integer
      from public.reading_sessions rs
      where rs.owner_id = v_uid and rs.local_date between v_week_start and p_reference_date
    ),
    'meditation_minutes', (
      select coalesce(sum(ms.minutes), 0)::integer
      from public.meditation_sessions ms
      where ms.owner_id = v_uid and ms.local_date between v_week_start and p_reference_date
    ),
    'expense_bob', (
      select pg_catalog.round(coalesce(sum(t.amount_bob), 0), 2)
      from public.transactions t
      where t.owner_id = v_uid and t.archived_at is null and t.kind = 'expense' and t.local_date between v_week_start and p_reference_date
    ),
    'prev_expense_bob', (
      select pg_catalog.round(coalesce(sum(t.amount_bob), 0), 2)
      from public.transactions t
      where t.owner_id = v_uid and t.archived_at is null and t.kind = 'expense' and t.local_date between v_prev_week_start and v_prev_week_end
    ),
    'income_bob', (
      select pg_catalog.round(coalesce(sum(t.amount_bob), 0), 2)
      from public.transactions t
      where t.owner_id = v_uid and t.archived_at is null and t.kind = 'income' and t.local_date between v_week_start and p_reference_date
    ),
    'cooldown_saved_bob', (
      select pg_catalog.round(coalesce(sum(pc.est_amount_bob), 0), 2)
      from public.purchase_cooldowns pc
      where pc.owner_id = v_uid and pc.decision = 'skipped'
        and (coalesce(pc.decided_at, pc.created_at) at time zone v_tz)::date between v_week_start and p_reference_date
    ),
    'cooldown_skipped_count', (
      select count(*)::integer
      from public.purchase_cooldowns pc
      where pc.owner_id = v_uid and pc.decision = 'skipped'
        and (coalesce(pc.decided_at, pc.created_at) at time zone v_tz)::date between v_week_start and p_reference_date
    ),
    'active_cycle', v_active_cycle,
    'cycle_goals', v_cycle_goals,
    'wins', v_wins,
    'habits_performance', v_habits_perf,
    'weekly_journal_exists', v_weekly_journal_exists,
    'latest_weekly_journal_id', v_weekly_journal_id,
    'ai_enabled', v_ai_enabled
  )
  into v_weekly_review;

  return pg_catalog.jsonb_build_object(
    'reference_date', p_reference_date,
    'from_date', v_from,
    'days', v_days,
    'week_start', v_week_start,
    'week_end', p_reference_date,
    'daily_series', v_daily_series,
    'weekly_series', v_weekly_series,
    'weekly_review', v_weekly_review
  );
end;
$$;

revoke all on function public.cross_module_overview(date, integer) from public;
grant execute on function public.cross_module_overview(date, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. public.digest_run_snapshot(p_kind, p_reference_date)
-- Exclusive to service_role (called by Go daily-digest Lambda with SigV4).
-- Single Postgres read across profiles for daily check-in and weekly review.
-- ---------------------------------------------------------------------------
create or replace function public.digest_run_snapshot(
  p_kind text,
  p_reference_date date default null
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_users jsonb := '[]'::jsonb;
begin
  if p_kind not in ('daily_checkin', 'weekly_review') then
    raise exception 'Invalid digest kind: %', p_kind using errcode = '22023';
  end if;

  if p_kind = 'daily_checkin' then
    select coalesce(
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'owner_id', p.owner_id,
          'display_name', p.display_name,
          'timezone', coalesce(nullif(pg_catalog.btrim(p.timezone), ''), 'America/La_Paz'),
          'local_date', d.local_date,
          'checkin_time', pg_catalog.to_char(p.checkin_time::interval, 'HH24:MI'),
          'checkin_done', (ci.id is not null),
          'checkin_score', ci.score,
          'habits_total', (
            select count(*)::integer
            from public.habits h
            where h.owner_id = p.owner_id
              and h.archived_at is null
              and h.start_date <= d.local_date
              and extract(isodow from d.local_date)::smallint = any(h.weekdays)
          ),
          'habits_done', (
            select count(*)::integer
            from public.habit_logs hl
            join public.habits h on h.id = hl.habit_id and h.owner_id = p.owner_id and h.archived_at is null
            where hl.owner_id = p.owner_id
              and hl.local_date = d.local_date
              and hl.status = 'done'
          ),
          'avoid_pending', (
            select count(*)::integer
            from public.habits h
            where h.owner_id = p.owner_id
              and h.archived_at is null
              and h.polarity = 'avoid'
              and h.start_date <= d.local_date
              and extract(isodow from d.local_date)::smallint = any(h.weekdays)
              and not exists (
                select 1
                from public.habit_logs hl
                where hl.owner_id = p.owner_id
                  and hl.habit_id = h.id
                  and hl.local_date = d.local_date
              )
          )
        )
      ),
      '[]'::jsonb
    )
    into v_users
    from public.profiles p
    cross join lateral (
      select coalesce(
        p_reference_date,
        (now() at time zone coalesce(nullif(pg_catalog.btrim(p.timezone), ''), 'America/La_Paz'))::date
      ) as local_date
    ) d
    left join public.daily_checkins ci
      on ci.owner_id = p.owner_id and ci.local_date = d.local_date;
  else
    select coalesce(
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'owner_id', p.owner_id,
          'display_name', p.display_name,
          'timezone', d.tz,
          'local_date', d.local_date,
          'checkin_time', pg_catalog.to_char(p.checkin_time::interval, 'HH24:MI'),
          'week_start', d.week_start,
          'week_end', d.local_date,
          'avg_score', (
            select pg_catalog.round(avg(c.score), 1)
            from public.daily_checkins c
            where c.owner_id = p.owner_id and c.local_date between d.week_start and d.local_date
          ),
          'checkins_count', (
            select count(*)::integer
            from public.daily_checkins c
            where c.owner_id = p.owner_id and c.local_date between d.week_start and d.local_date
          ),
          'workout_sessions', (
            select count(*)::integer
            from public.workout_sessions w
            where w.owner_id = p.owner_id and w.archived_at is null and w.local_date between d.week_start and d.local_date
          ),
          'workout_volume_kg', (
            select pg_catalog.round(coalesce(sum(w.total_volume_kg), 0), 1)
            from public.workout_sessions w
            where w.owner_id = p.owner_id and w.archived_at is null and w.local_date between d.week_start and d.local_date
          ),
          'clean_meals_total', (
            select count(*) filter (where m.is_clean_meal = true)::integer
            from public.meal_logs m
            where m.owner_id = p.owner_id and m.local_date between d.week_start and d.local_date
          ),
          'avg_water_ml', (
            select coalesce(pg_catalog.round(avg(day_ml))::integer, 0)
            from (
              select wl.local_date, sum(wl.amount_ml)::numeric as day_ml
              from public.water_logs wl
              where wl.owner_id = p.owner_id and wl.local_date between d.week_start and d.local_date
              group by wl.local_date
            ) wd
          ),
          'reading_minutes', (
            select coalesce(sum(rs.minutes), 0)::integer
            from public.reading_sessions rs
            where rs.owner_id = p.owner_id and rs.local_date between d.week_start and d.local_date
          ),
          'meditation_minutes', (
            select coalesce(sum(ms.minutes), 0)::integer
            from public.meditation_sessions ms
            where ms.owner_id = p.owner_id and ms.local_date between d.week_start and d.local_date
          ),
          'expense_bob', (
            select pg_catalog.round(coalesce(sum(t.amount_bob), 0), 2)
            from public.transactions t
            where t.owner_id = p.owner_id and t.archived_at is null and t.kind = 'expense' and t.local_date between d.week_start and d.local_date
          ),
          'cooldown_saved_bob', (
            select pg_catalog.round(coalesce(sum(pc.est_amount_bob), 0), 2)
            from public.purchase_cooldowns pc
            where pc.owner_id = p.owner_id and pc.decision = 'skipped'
              and (coalesce(pc.decided_at, pc.created_at) at time zone d.tz)::date between d.week_start and d.local_date
          ),
          'top_habit', (
            select pg_catalog.jsonb_build_object(
              'name', hs.name,
              'polarity', hs.polarity,
              'done_7d', hs.done_7d,
              'expected_7d', hs.expected_7d,
              'relapsed_7d', hs.relapsed_7d,
              'rate_7d', hs.rate_7d
            )
            from (
              select
                h.name,
                h.polarity,
                h.done_7d,
                h.expected_7d,
                h.relapsed_7d,
                case when h.expected_7d > 0 then least(100, pg_catalog.round((h.done_7d::numeric / h.expected_7d::numeric) * 100)::integer) else 0 end as rate_7d
              from (
                select
                  hb.name,
                  hb.polarity,
                  (
                    select count(*)::integer
                    from pg_catalog.generate_series(d.week_start::timestamp, d.local_date::timestamp, interval '1 day') as gs
                    where extract(isodow from gs)::smallint = any(hb.weekdays)
                      and gs::date >= hb.start_date
                  ) as expected_7d,
                  (
                    select count(*)::integer
                    from public.habit_logs hl
                    where hl.owner_id = p.owner_id and hl.habit_id = hb.id
                      and hl.local_date between d.week_start and d.local_date and hl.status = 'done'
                  ) as done_7d,
                  (
                    select count(*)::integer
                    from public.habit_logs hl
                    where hl.owner_id = p.owner_id and hl.habit_id = hb.id
                      and hl.local_date between d.week_start and d.local_date and hl.status = 'relapsed'
                  ) as relapsed_7d
                from public.habits hb
                where hb.owner_id = p.owner_id and hb.archived_at is null
              ) h
              where h.expected_7d > 0
            ) hs
            order by hs.rate_7d desc, hs.done_7d desc
            limit 1
          ),
          'weak_habit', (
            select pg_catalog.jsonb_build_object(
              'name', hs.name,
              'polarity', hs.polarity,
              'done_7d', hs.done_7d,
              'expected_7d', hs.expected_7d,
              'relapsed_7d', hs.relapsed_7d,
              'rate_7d', hs.rate_7d
            )
            from (
              select
                h.name,
                h.polarity,
                h.done_7d,
                h.expected_7d,
                h.relapsed_7d,
                case when h.expected_7d > 0 then least(100, pg_catalog.round((h.done_7d::numeric / h.expected_7d::numeric) * 100)::integer) else 0 end as rate_7d
              from (
                select
                  hb.name,
                  hb.polarity,
                  (
                    select count(*)::integer
                    from pg_catalog.generate_series(d.week_start::timestamp, d.local_date::timestamp, interval '1 day') as gs
                    where extract(isodow from gs)::smallint = any(hb.weekdays)
                      and gs::date >= hb.start_date
                  ) as expected_7d,
                  (
                    select count(*)::integer
                    from public.habit_logs hl
                    where hl.owner_id = p.owner_id and hl.habit_id = hb.id
                      and hl.local_date between d.week_start and d.local_date and hl.status = 'done'
                  ) as done_7d,
                  (
                    select count(*)::integer
                    from public.habit_logs hl
                    where hl.owner_id = p.owner_id and hl.habit_id = hb.id
                      and hl.local_date between d.week_start and d.local_date and hl.status = 'relapsed'
                  ) as relapsed_7d
                from public.habits hb
                where hb.owner_id = p.owner_id and hb.archived_at is null
              ) h
              where h.expected_7d > 0
            ) hs
            order by hs.rate_7d asc, hs.relapsed_7d desc
            limit 1
          ),
          'cycle_goals', (
            select coalesce(
              pg_catalog.jsonb_agg(
                pg_catalog.jsonb_build_object(
                  'title', g.title,
                  'progress_pct', g.progress_pct
                )
                order by g.priority asc, g.created_at asc
              ),
              '[]'::jsonb
            )
            from public.cycle_goals g
            join public.cycles c on c.id = g.cycle_id
            where g.owner_id = p.owner_id
              and c.owner_id = p.owner_id
              and c.status = 'active'
              and c.archived_at is null
          ),
          'wins', (
            select coalesce(
              pg_catalog.jsonb_agg(
                pg_catalog.jsonb_build_object(
                  'local_date', ci.local_date,
                  'wins_note', ci.wins_note
                )
                order by ci.local_date desc
              ),
              '[]'::jsonb
            )
            from public.daily_checkins ci
            where ci.owner_id = p.owner_id
              and ci.local_date between d.week_start and d.local_date
              and pg_catalog.btrim(ci.wins_note) <> ''
          ),
          'weekly_journal_exists', exists (
            select 1
            from public.journal_entries je
            where je.owner_id = p.owner_id
              and je.archived_at is null
              and je.template_kind = 'weekly_review'
              and je.local_date between d.week_start and d.local_date
          )
        )
      ),
      '[]'::jsonb
    )
    into v_users
    from public.profiles p
    cross join lateral (
      select
        coalesce(nullif(pg_catalog.btrim(p.timezone), ''), 'America/La_Paz') as tz,
        coalesce(
          p_reference_date,
          (now() at time zone coalesce(nullif(pg_catalog.btrim(p.timezone), ''), 'America/La_Paz'))::date
        ) as local_date,
        (
          coalesce(
            p_reference_date,
            (now() at time zone coalesce(nullif(pg_catalog.btrim(p.timezone), ''), 'America/La_Paz'))::date
          ) - 6
        ) as week_start
    ) d;
  end if;

  return pg_catalog.jsonb_build_object(
    'kind', p_kind,
    'users', v_users
  );
end;
$$;

revoke all on function public.digest_run_snapshot(text, date) from public;
revoke all on function public.digest_run_snapshot(text, date) from anon;
revoke all on function public.digest_run_snapshot(text, date) from authenticated;
grant execute on function public.digest_run_snapshot(text, date) to service_role;
