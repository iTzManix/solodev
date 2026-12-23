-- F3 Fitness & AI Audit schema:
--   exercises, workout_sessions, workout_sets, fitness_goals, body_metrics, ai_requests
-- + RPCs:
--   save_workout_session(jsonb)
--   fitness_summary(date)
--   exercise_progression(uuid, integer)
--   today_overview(date) [updated to add fitness_today and fitness_week]
--
-- Security: RLS enabled on all tables, owner_id = (select auth.uid()), zero anon grants,
--   all RPCs are SECURITY INVOKER with search_path = ''.
-- NOTE: Never qualify extract(...) as pg_catalog.extract(...) in PostgreSQL.

-- ---------------------------------------------------------------------------
-- 1. public.exercises
-- ---------------------------------------------------------------------------
create table public.exercises (
  id                uuid primary key default gen_random_uuid(),
  owner_id          text not null default auth.uid() references auth."user"(id) on delete cascade,
  name              text not null check (char_length(name) between 1 and 140),
  name_es           text not null default '' check (char_length(name_es) <= 140),
  muscle_primary    text not null default 'other' check (
    muscle_primary in (
      'chest', 'upper_back', 'lats', 'lower_back',
      'front_delts', 'side_delts', 'rear_delts',
      'biceps', 'triceps', 'forearms',
      'quads', 'hamstrings', 'glutes', 'calves',
      'abs', 'obliques', 'full_body', 'cardio', 'other'
    )
  ),
  muscles_secondary text[] not null default '{}',
  equipment         text not null default '' check (char_length(equipment) <= 60),
  aliases           text[] not null default '{}',
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  archived_at       timestamptz
);

create unique index exercises_owner_name_lower_uidx
  on public.exercises (owner_id, lower(name))
  where archived_at is null;

create index exercises_owner_muscle_idx
  on public.exercises (owner_id, muscle_primary);

alter table public.exercises enable row level security;

create policy "exercises_select_own" on public.exercises
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "exercises_insert_own" on public.exercises
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "exercises_update_own" on public.exercises
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "exercises_delete_own" on public.exercises
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.exercises to authenticated;

create trigger exercises_touch_updated_at
  before update on public.exercises
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 2. public.workout_sessions
-- ---------------------------------------------------------------------------
create table public.workout_sessions (
  id              uuid primary key default gen_random_uuid(),
  owner_id        text not null default auth.uid() references auth."user"(id) on delete cascade,
  kind            text not null default 'strength_app' check (
    kind in ('strength_app', 'dance', 'mma', 'calisthenics', 'cardio', 'walk', 'other')
  ),
  title           text not null check (char_length(title) between 1 and 200),
  started_at      timestamptz not null default now(),
  ended_at        timestamptz,
  local_date      date not null,
  duration_s      integer not null default 0 check (duration_s between 0 and 86400),
  total_volume_kg numeric(10, 2) not null default 0 check (total_volume_kg >= 0 and total_volume_kg <= 9999999),
  total_sets      smallint not null default 0 check (total_sets between 0 and 1000),
  records_count   smallint not null default 0 check (records_count between 0 and 200),
  feeling         text check (feeling is null or feeling in ('terrible', 'bad', 'ok', 'good', 'great')),
  effort_rpe      smallint check (effort_rpe is null or (effort_rpe between 1 and 10)),
  calories        integer check (calories is null or (calories between 0 and 20000)),
  muscle_load     jsonb not null default '{}'::jsonb,
  source          text not null default 'manual' check (source in ('screenshot_ai', 'text_parse', 'manual')),
  raw_summary     text not null default '' check (char_length(raw_summary) <= 10000),
  parser_version  text not null default '' check (char_length(parser_version) <= 40),
  details         jsonb not null default '{}'::jsonb,
  notes           text not null default '' check (char_length(notes) <= 10000),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  archived_at     timestamptz,
  constraint workout_sessions_ended_after_started check (ended_at is null or ended_at >= started_at)
);

create index workout_sessions_owner_date_idx
  on public.workout_sessions (owner_id, local_date desc);

create index workout_sessions_owner_kind_date_idx
  on public.workout_sessions (owner_id, kind, local_date desc);

alter table public.workout_sessions enable row level security;

create policy "workout_sessions_select_own" on public.workout_sessions
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "workout_sessions_insert_own" on public.workout_sessions
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "workout_sessions_update_own" on public.workout_sessions
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "workout_sessions_delete_own" on public.workout_sessions
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.workout_sessions to authenticated;

create trigger workout_sessions_touch_updated_at
  before update on public.workout_sessions
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 3. public.workout_sets
-- ---------------------------------------------------------------------------
create table public.workout_sets (
  id             uuid primary key default gen_random_uuid(),
  owner_id       text not null default auth.uid() references auth."user"(id) on delete cascade,
  session_id     uuid not null references public.workout_sessions(id) on delete cascade,
  exercise_id    uuid not null references public.exercises(id) on delete restrict,
  exercise_order smallint not null default 0 check (exercise_order between 0 and 200),
  set_number     smallint not null default 1 check (set_number between 1 and 100),
  set_type       text not null default 'normal' check (set_type in ('normal', 'failure', 'warmup', 'dropset')),
  weight_kg      numeric(6, 2) check (weight_kg is null or (weight_kg >= 0 and weight_kg <= 2000)),
  reps           smallint check (reps is null or (reps between 0 and 1000)),
  duration_s     integer check (duration_s is null or (duration_s between 0 and 86400)),
  distance_m     numeric(8, 2) check (distance_m is null or (distance_m >= 0 and distance_m <= 500000)),
  is_pr          boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index workout_sets_owner_idx
  on public.workout_sets (owner_id);

create index workout_sets_session_order_idx
  on public.workout_sets (session_id, exercise_order, set_number);

create index workout_sets_owner_exercise_created_idx
  on public.workout_sets (owner_id, exercise_id, created_at desc);

alter table public.workout_sets enable row level security;

create policy "workout_sets_select_own" on public.workout_sets
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "workout_sets_insert_own" on public.workout_sets
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "workout_sets_update_own" on public.workout_sets
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "workout_sets_delete_own" on public.workout_sets
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.workout_sets to authenticated;

create trigger workout_sets_touch_updated_at
  before update on public.workout_sets
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 4. public.fitness_goals
-- ---------------------------------------------------------------------------
create table public.fitness_goals (
  id           uuid primary key default gen_random_uuid(),
  owner_id     text not null default auth.uid() references auth."user"(id) on delete cascade,
  title        text not null default '' check (char_length(title) <= 140),
  metric       text not null check (
    metric in ('sessions_per_week', 'volume_per_week', 'exercise_1rm', 'minutes_per_week')
  ),
  exercise_id  uuid references public.exercises(id) on delete set null,
  target_value numeric(10, 2) not null check (target_value > 0),
  deadline     date,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  archived_at  timestamptz
);

create index fitness_goals_owner_active_idx
  on public.fitness_goals (owner_id, is_active);

create index fitness_goals_exercise_idx
  on public.fitness_goals (exercise_id);

alter table public.fitness_goals enable row level security;

create policy "fitness_goals_select_own" on public.fitness_goals
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "fitness_goals_insert_own" on public.fitness_goals
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "fitness_goals_update_own" on public.fitness_goals
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "fitness_goals_delete_own" on public.fitness_goals
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.fitness_goals to authenticated;

create trigger fitness_goals_touch_updated_at
  before update on public.fitness_goals
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 5. public.body_metrics
-- ---------------------------------------------------------------------------
create table public.body_metrics (
  id           uuid primary key default gen_random_uuid(),
  owner_id     text not null default auth.uid() references auth."user"(id) on delete cascade,
  local_date   date not null,
  weight_kg    numeric(5, 2) check (weight_kg is null or (weight_kg > 20 and weight_kg <= 400)),
  waist_cm     numeric(5, 2) check (waist_cm is null or (waist_cm > 30 and waist_cm <= 250)),
  body_fat_pct numeric(4, 1) check (body_fat_pct is null or (body_fat_pct >= 2 and body_fat_pct <= 70)),
  note         text not null default '' check (char_length(note) <= 1000),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint body_metrics_owner_date_unique unique (owner_id, local_date),
  constraint body_metrics_at_least_one_value check (
    weight_kg is not null or waist_cm is not null or body_fat_pct is not null
  )
);

create index body_metrics_owner_date_idx
  on public.body_metrics (owner_id, local_date desc);

alter table public.body_metrics enable row level security;

create policy "body_metrics_select_own" on public.body_metrics
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "body_metrics_insert_own" on public.body_metrics
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "body_metrics_update_own" on public.body_metrics
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "body_metrics_delete_own" on public.body_metrics
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.body_metrics to authenticated;

create trigger body_metrics_touch_updated_at
  before update on public.body_metrics
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 6. public.ai_requests (lightweight audit, never stores prompts or images)
-- ---------------------------------------------------------------------------
create table public.ai_requests (
  id            uuid primary key default gen_random_uuid(),
  owner_id      text not null default auth.uid() references auth."user"(id) on delete cascade,
  feature       text not null check (char_length(feature) between 1 and 80),
  provider      text not null default 'gemini' check (provider in ('gemini', 'openrouter', 'none')),
  model         text not null check (char_length(model) between 1 and 120),
  input_tokens  integer not null default 0 check (input_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
  status        text not null check (status in ('ok', 'fallback_ok', 'rate_limited', 'error', 'disabled')),
  latency_ms    integer not null default 0 check (latency_ms >= 0),
  created_at    timestamptz not null default now()
);

create index ai_requests_owner_created_idx
  on public.ai_requests (owner_id, created_at desc);

alter table public.ai_requests enable row level security;

create policy "ai_requests_select_own" on public.ai_requests
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "ai_requests_insert_own" on public.ai_requests
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "ai_requests_update_own" on public.ai_requests
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "ai_requests_delete_own" on public.ai_requests
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.ai_requests to authenticated;

-- ---------------------------------------------------------------------------
-- 7. RPC: public.save_workout_session(p_payload jsonb)
-- Atomic create/update of session + exercises auto-resolution + sets insert
-- ---------------------------------------------------------------------------
create or replace function public.save_workout_session(p_payload jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid text;
  v_session_id uuid;
  v_existing_id uuid;
  v_kind text;
  v_title text;
  v_local_date date;
  v_started_at timestamptz;
  v_ended_at timestamptz;
  v_duration_s integer;
  v_feeling text;
  v_effort_rpe smallint;
  v_calories integer;
  v_muscle_load jsonb;
  v_source text;
  v_raw_summary text;
  v_parser_version text;
  v_details jsonb;
  v_notes text;
  v_exercises jsonb;
  v_ex jsonb;
  v_set jsonb;
  v_ex_id uuid;
  v_ex_name text;
  v_ex_name_es text;
  v_ex_muscle text;
  v_ex_equipment text;
  v_ex_order smallint := 0;
  v_set_num smallint;
  v_set_type text;
  v_weight numeric(6, 2);
  v_reps smallint;
  v_set_dur integer;
  v_set_dist numeric(8, 2);
  v_is_pr boolean;
  v_total_sets integer := 0;
  v_total_volume numeric(10, 2) := 0;
  v_records_count integer := 0;
  v_exercises_created integer := 0;
  v_session public.workout_sessions;
  v_raw_id text;
  v_raw_ex_id text;
  v_manual_volume numeric(10, 2);
  v_manual_sets integer;
  v_manual_records integer;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_payload is null or pg_catalog.jsonb_typeof(p_payload) <> 'object' then
    raise exception 'Payload must be a JSON object' using errcode = '22023';
  end if;

  v_kind := coalesce(nullif(p_payload->>'kind', ''), 'strength_app');
  v_title := pg_catalog.btrim(coalesce(p_payload->>'title', ''));
  if pg_catalog.char_length(v_title) = 0 then
    raise exception 'Session title is required' using errcode = '22023';
  end if;

  v_local_date := (p_payload->>'local_date')::date;
  if v_local_date is null then
    raise exception 'local_date is required' using errcode = '22023';
  end if;

  v_started_at := coalesce(nullif(p_payload->>'started_at', '')::timestamptz, pg_catalog.now());
  v_ended_at := nullif(p_payload->>'ended_at', '')::timestamptz;
  v_duration_s := greatest(0, least(86400, coalesce((p_payload->>'duration_s')::integer, 0)));
  v_feeling := nullif(p_payload->>'feeling', '');
  v_effort_rpe := nullif(p_payload->>'effort_rpe', '')::smallint;
  v_calories := nullif(p_payload->>'calories', '')::integer;
  v_muscle_load := case
    when pg_catalog.jsonb_typeof(p_payload->'muscle_load') = 'object' then p_payload->'muscle_load'
    else '{}'::jsonb
  end;
  v_source := coalesce(nullif(p_payload->>'source', ''), 'manual');
  v_raw_summary := pg_catalog.left(coalesce(p_payload->>'raw_summary', ''), 10000);
  v_parser_version := pg_catalog.left(coalesce(p_payload->>'parser_version', ''), 40);
  v_details := case
    when pg_catalog.jsonb_typeof(p_payload->'details') = 'object' then p_payload->'details'
    else '{}'::jsonb
  end;
  v_notes := pg_catalog.left(coalesce(p_payload->>'notes', ''), 10000);
  v_exercises := case
    when pg_catalog.jsonb_typeof(p_payload->'exercises') = 'array' then p_payload->'exercises'
    else '[]'::jsonb
  end;

  v_raw_id := nullif(pg_catalog.btrim(coalesce(p_payload->>'id', '')), '');
  if v_raw_id is not null and v_raw_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    v_existing_id := v_raw_id::uuid;
  end if;

  if v_existing_id is not null then
    select id into v_session_id
    from public.workout_sessions
    where id = v_existing_id and owner_id = v_uid;

    if v_session_id is null then
      raise exception 'Workout session not found' using errcode = 'P0002';
    end if;

    update public.workout_sessions
    set kind = v_kind,
        title = pg_catalog.left(v_title, 200),
        started_at = v_started_at,
        ended_at = v_ended_at,
        local_date = v_local_date,
        duration_s = v_duration_s,
        feeling = v_feeling,
        effort_rpe = v_effort_rpe,
        calories = v_calories,
        muscle_load = v_muscle_load,
        source = v_source,
        raw_summary = v_raw_summary,
        parser_version = v_parser_version,
        details = v_details,
        notes = v_notes,
        archived_at = null
    where id = v_session_id and owner_id = v_uid;

    delete from public.workout_sets
    where session_id = v_session_id and owner_id = v_uid;
  else
    insert into public.workout_sessions (
      owner_id, kind, title, started_at, ended_at, local_date, duration_s,
      feeling, effort_rpe, calories, muscle_load, source, raw_summary,
      parser_version, details, notes
    )
    values (
      v_uid, v_kind, pg_catalog.left(v_title, 200), v_started_at, v_ended_at, v_local_date, v_duration_s,
      v_feeling, v_effort_rpe, v_calories, v_muscle_load, v_source, v_raw_summary,
      v_parser_version, v_details, v_notes
    )
    returning id into v_session_id;
  end if;

  -- Insert exercises (auto-create if new) and sets
  for v_ex in select value from pg_catalog.jsonb_array_elements(v_exercises) loop
    v_ex_name := pg_catalog.btrim(coalesce(v_ex->>'name', ''));
    if pg_catalog.char_length(v_ex_name) = 0 then
      continue;
    end if;

    v_ex_id := null;
    v_raw_ex_id := nullif(pg_catalog.btrim(coalesce(v_ex->>'exercise_id', '')), '');
    if v_raw_ex_id is not null and v_raw_ex_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      select id into v_ex_id
      from public.exercises
      where id = v_raw_ex_id::uuid and owner_id = v_uid;
    end if;

    if v_ex_id is null then
      select id into v_ex_id
      from public.exercises
      where owner_id = v_uid
        and archived_at is null
        and lower(name) = lower(pg_catalog.left(v_ex_name, 140))
      limit 1;
    end if;

    if v_ex_id is null then
      v_ex_name_es := pg_catalog.left(coalesce(v_ex->>'name_es', ''), 140);
      v_ex_muscle := coalesce(nullif(v_ex->>'muscle_primary', ''), 'other');
      if v_ex_muscle not in (
        'chest', 'upper_back', 'lats', 'lower_back',
        'front_delts', 'side_delts', 'rear_delts',
        'biceps', 'triceps', 'forearms',
        'quads', 'hamstrings', 'glutes', 'calves',
        'abs', 'obliques', 'full_body', 'cardio', 'other'
      ) then
        v_ex_muscle := 'other';
      end if;
      v_ex_equipment := pg_catalog.left(coalesce(v_ex->>'equipment', ''), 60);

      insert into public.exercises (
        owner_id, name, name_es, muscle_primary, equipment
      )
      values (
        v_uid, pg_catalog.left(v_ex_name, 140), v_ex_name_es, v_ex_muscle, v_ex_equipment
      )
      returning id into v_ex_id;

      v_exercises_created := v_exercises_created + 1;
    end if;

    if pg_catalog.jsonb_typeof(v_ex->'sets') = 'array' then
      v_set_num := 1;
      for v_set in select value from pg_catalog.jsonb_array_elements(v_ex->'sets') loop
        v_set_type := coalesce(nullif(v_set->>'set_type', ''), 'normal');
        if v_set_type not in ('normal', 'failure', 'warmup', 'dropset') then
          v_set_type := 'normal';
        end if;
        v_weight := nullif(v_set->>'weight_kg', '')::numeric(6, 2);
        v_reps := nullif(v_set->>'reps', '')::smallint;
        v_set_dur := nullif(v_set->>'duration_s', '')::integer;
        v_set_dist := nullif(v_set->>'distance_m', '')::numeric(8, 2);
        v_is_pr := coalesce((v_set->>'is_pr')::boolean, false);

        insert into public.workout_sets (
          owner_id, session_id, exercise_id, exercise_order, set_number,
          set_type, weight_kg, reps, duration_s, distance_m, is_pr
        )
        values (
          v_uid, v_session_id, v_ex_id, v_ex_order,
          coalesce(nullif(v_set->>'set_number', '')::smallint, v_set_num),
          v_set_type, v_weight, v_reps, v_set_dur, v_set_dist, v_is_pr
        );

        v_total_sets := v_total_sets + 1;
        if v_set_type <> 'warmup' and v_weight is not null and v_reps is not null then
          v_total_volume := v_total_volume + (v_weight * v_reps);
        end if;
        if v_is_pr then
          v_records_count := v_records_count + 1;
        end if;

        v_set_num := v_set_num + 1;
      end loop;
    end if;

    v_ex_order := v_ex_order + 1;
  end loop;

  v_manual_volume := nullif(p_payload->>'total_volume_kg', '')::numeric(10, 2);
  v_manual_sets := nullif(p_payload->>'total_sets', '')::integer;
  v_manual_records := nullif(p_payload->>'records_count', '')::integer;

  if v_total_sets = 0 then
    v_total_sets := greatest(0, least(1000, coalesce(v_manual_sets, 0)));
    v_total_volume := greatest(0, coalesce(v_manual_volume, 0));
    v_records_count := greatest(0, least(200, coalesce(v_manual_records, 0)));
  elsif v_records_count = 0 and v_manual_records is not null and v_manual_records > 0 then
    v_records_count := least(200, v_manual_records);
  end if;

  update public.workout_sessions
  set total_sets = v_total_sets::smallint,
      total_volume_kg = pg_catalog.round(v_total_volume, 2),
      records_count = v_records_count::smallint
  where id = v_session_id and owner_id = v_uid
  returning * into v_session;

  return pg_catalog.jsonb_build_object(
    'id', v_session_id,
    'session', pg_catalog.to_jsonb(v_session),
    'sets_count', v_total_sets,
    'exercises_created', v_exercises_created
  );
end;
$$;

revoke all on function public.save_workout_session(jsonb) from public;
grant execute on function public.save_workout_session(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 8. RPC: public.fitness_summary(p_reference_date date)
-- Returns 12-week volume history, current week stats, weekly goal streak,
-- 30-day weighted muscle_load, active_goals, and latest_body_metric.
-- ---------------------------------------------------------------------------
create or replace function public.fitness_summary(p_reference_date date)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid text;
  v_week_starts_on integer := 1;
  v_isodow integer;
  v_week_offset integer;
  v_current_week_start date;
  v_first_week_start date;
  v_target_sessions integer := 5;
  v_has_explicit_goal boolean := false;
  v_weekly_volume jsonb;
  v_current_week jsonb;
  v_current_week_sessions integer := 0;
  v_current_streak integer := 0;
  v_best_streak integer := 0;
  v_running integer := 0;
  v_streak_open boolean := true;
  v_wk date;
  v_wk_count integer;
  v_muscle_load jsonb := '{}'::jsonb;
  v_muscle_sum numeric := 0;
  v_muscle_rec record;
  v_active_goals jsonb;
  v_latest_metric jsonb;
  v_total_sessions_30d integer := 0;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select coalesce(week_starts_on, 1) into v_week_starts_on
  from public.profiles
  where owner_id = v_uid;

  if v_week_starts_on not in (1, 7) then
    v_week_starts_on := 1;
  end if;

  v_isodow := extract(isodow from p_reference_date)::integer;
  v_week_offset := (v_isodow - v_week_starts_on + 7) % 7;
  v_current_week_start := p_reference_date - v_week_offset;
  v_first_week_start := v_current_week_start - (11 * 7);

  select greatest(1, pg_catalog.ceil(g.target_value)::integer), true
  into v_target_sessions, v_has_explicit_goal
  from public.fitness_goals g
  where g.owner_id = v_uid
    and g.archived_at is null
    and g.is_active = true
    and g.metric = 'sessions_per_week'
  order by g.created_at desc
  limit 1;

  if not found then
    v_target_sessions := 5;
    v_has_explicit_goal := false;
  end if;

  with weeks as (
    select (v_first_week_start + (i * 7))::date as week_start
    from pg_catalog.generate_series(0, 11) as i
  ),
  agg as (
    select
      (ws.local_date - ((extract(isodow from ws.local_date)::integer - v_week_starts_on + 7) % 7))::date as week_start,
      count(*)::integer as sessions_count,
      coalesce(sum(ws.total_volume_kg), 0)::numeric(12, 2) as volume_kg,
      pg_catalog.round(coalesce(sum(ws.duration_s), 0)::numeric / 60, 0)::integer as duration_min,
      coalesce(sum(ws.total_sets), 0)::integer as total_sets
    from public.workout_sessions ws
    where ws.owner_id = v_uid
      and ws.archived_at is null
      and ws.local_date between v_first_week_start and (v_current_week_start + 6)
    group by 1
  )
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'week_start', w.week_start,
        'sessions_count', coalesce(a.sessions_count, 0),
        'volume_kg', coalesce(a.volume_kg, 0),
        'duration_min', coalesce(a.duration_min, 0),
        'total_sets', coalesce(a.total_sets, 0)
      ) order by w.week_start asc
    ),
    '[]'::jsonb
  )
  into v_weekly_volume
  from weeks w
  left join agg a on a.week_start = w.week_start;

  select pg_catalog.jsonb_build_object(
    'week_start', v_current_week_start,
    'week_end', v_current_week_start + 6,
    'sessions_count', count(*)::integer,
    'volume_kg', coalesce(sum(ws.total_volume_kg), 0)::numeric(12, 2),
    'duration_min', pg_catalog.round(coalesce(sum(ws.duration_s), 0)::numeric / 60, 0)::integer,
    'total_sets', coalesce(sum(ws.total_sets), 0)::integer,
    'records_count', coalesce(sum(ws.records_count), 0)::integer
  ),
  count(*)::integer
  into v_current_week, v_current_week_sessions
  from public.workout_sessions ws
  where ws.owner_id = v_uid
    and ws.archived_at is null
    and ws.local_date between v_current_week_start and (v_current_week_start + 6);

  -- Best weekly streak across last 52 weeks (ascending)
  for v_wk in
    select (v_current_week_start - (i * 7))::date
    from pg_catalog.generate_series(51, 0, -1) as i
  loop
    select count(*)::integer into v_wk_count
    from public.workout_sessions ws
    where ws.owner_id = v_uid
      and ws.archived_at is null
      and ws.local_date between v_wk and (v_wk + 6);

    if v_wk_count >= v_target_sessions then
      v_running := v_running + 1;
      if v_running > v_best_streak then
        v_best_streak := v_running;
      end if;
    elsif v_wk < v_current_week_start then
      v_running := 0;
    end if;
  end loop;

  -- Current weekly streak (descending; current week keeps streak open while in progress)
  for v_wk in
    select (v_current_week_start - (i * 7))::date
    from pg_catalog.generate_series(0, 51) as i
  loop
    exit when not v_streak_open;

    select count(*)::integer into v_wk_count
    from public.workout_sessions ws
    where ws.owner_id = v_uid
      and ws.archived_at is null
      and ws.local_date between v_wk and (v_wk + 6);

    if v_wk_count >= v_target_sessions then
      v_current_streak := v_current_streak + 1;
    elsif v_wk = v_current_week_start then
      null;
    else
      v_streak_open := false;
    end if;
  end loop;

  select count(*)::integer into v_total_sessions_30d
  from public.workout_sessions ws
  where ws.owner_id = v_uid
    and ws.archived_at is null
    and ws.local_date between (p_reference_date - 29) and p_reference_date;

  -- Aggregate weighted muscle_load over last 30 days
  select coalesce(sum(val), 0) into v_muscle_sum
  from (
    select
      kv.key as muscle,
      sum(greatest(ws.total_sets, 1)::numeric * greatest(0, (kv.value)::numeric)) as val
    from public.workout_sessions ws
    cross join lateral pg_catalog.jsonb_each_text(ws.muscle_load) as kv(key, value)
    where ws.owner_id = v_uid
      and ws.archived_at is null
      and ws.local_date between (p_reference_date - 29) and p_reference_date
      and kv.value ~ '^[0-9]+(\.[0-9]+)?$'
    group by kv.key
  ) t;

  if v_muscle_sum > 0 then
    for v_muscle_rec in
      select
        kv.key as muscle,
        pg_catalog.round(
          (sum(greatest(ws.total_sets, 1)::numeric * greatest(0, (kv.value)::numeric)) / v_muscle_sum) * 100,
          1
        ) as pct
      from public.workout_sessions ws
      cross join lateral pg_catalog.jsonb_each_text(ws.muscle_load) as kv(key, value)
      where ws.owner_id = v_uid
        and ws.archived_at is null
        and ws.local_date between (p_reference_date - 29) and p_reference_date
        and kv.value ~ '^[0-9]+(\.[0-9]+)?$'
      group by kv.key
      order by pct desc
    loop
      v_muscle_load := v_muscle_load || pg_catalog.jsonb_build_object(v_muscle_rec.muscle, v_muscle_rec.pct);
    end loop;
  end if;

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', g.id,
        'title', g.title,
        'metric', g.metric,
        'exercise_id', g.exercise_id,
        'exercise_name', e.name,
        'target_value', g.target_value,
        'deadline', g.deadline,
        'is_active', g.is_active
      ) order by g.created_at asc
    ),
    '[]'::jsonb
  )
  into v_active_goals
  from public.fitness_goals g
  left join public.exercises e on e.id = g.exercise_id and e.owner_id = v_uid
  where g.owner_id = v_uid
    and g.archived_at is null
    and g.is_active = true;

  select pg_catalog.to_jsonb(bm) into v_latest_metric
  from public.body_metrics bm
  where bm.owner_id = v_uid
  order by bm.local_date desc
  limit 1;

  return pg_catalog.jsonb_build_object(
    'reference_date', p_reference_date,
    'sessions_30d', v_total_sessions_30d,
    'current_week', v_current_week,
    'weekly_streak', pg_catalog.jsonb_build_object(
      'current_weeks', v_current_streak,
      'best_weeks', v_best_streak,
      'target_sessions', v_target_sessions,
      'current_week_sessions', v_current_week_sessions,
      'has_explicit_goal', v_has_explicit_goal
    ),
    'weekly_volume', v_weekly_volume,
    'muscle_load_30d', v_muscle_load,
    'active_goals', v_active_goals,
    'latest_body_metric', v_latest_metric
  );
end;
$$;

revoke all on function public.fitness_summary(date) from public;
grant execute on function public.fitness_summary(date) to authenticated;

-- ---------------------------------------------------------------------------
-- 9. RPC: public.exercise_progression(p_exercise_id uuid, p_limit integer)
-- ---------------------------------------------------------------------------
create or replace function public.exercise_progression(
  p_exercise_id uuid,
  p_limit integer default 24
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid text;
  v_safe_limit integer;
  v_result jsonb;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  v_safe_limit := greatest(1, least(120, coalesce(p_limit, 24)));

  with grouped as (
    select
      ws.id as session_id,
      ws.local_date,
      ws.title as session_title,
      coalesce(max(case when st.set_type <> 'warmup' then st.weight_kg end), 0)::numeric(8, 2) as max_weight_kg,
      coalesce(
        max(
          case
            when st.set_type <> 'warmup' and st.weight_kg is not null and st.reps is not null and st.reps > 0
              then st.weight_kg * (1 + (st.reps::numeric / 30.0))
          end
        ),
        0
      )::numeric(8, 2) as best_e1rm_kg,
      coalesce(
        sum(
          case
            when st.set_type <> 'warmup' and st.weight_kg is not null and st.reps is not null
              then st.weight_kg * st.reps
            else 0
          end
        ),
        0
      )::numeric(12, 2) as total_volume_kg,
      count(*) filter (where st.set_type <> 'warmup')::integer as working_sets,
      count(*) filter (where st.set_type = 'failure')::integer as failure_sets,
      bool_or(st.is_pr) as has_pr
    from public.workout_sets st
    join public.workout_sessions ws
      on ws.id = st.session_id and ws.owner_id = v_uid
    where st.owner_id = v_uid
      and st.exercise_id = p_exercise_id
      and ws.archived_at is null
    group by ws.id, ws.local_date, ws.title
    order by ws.local_date desc, max(st.created_at) desc
    limit v_safe_limit
  )
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'session_id', g.session_id,
        'local_date', g.local_date,
        'session_title', g.session_title,
        'max_weight_kg', g.max_weight_kg,
        'best_e1rm_kg', pg_catalog.round(g.best_e1rm_kg, 1),
        'total_volume_kg', pg_catalog.round(g.total_volume_kg, 2),
        'working_sets', g.working_sets,
        'failure_sets', g.failure_sets,
        'has_pr', coalesce(g.has_pr, false)
      ) order by g.local_date asc, g.session_id asc
    ),
    '[]'::jsonb
  )
  into v_result
  from grouped g;

  return v_result;
end;
$$;

revoke all on function public.exercise_progression(uuid, integer) from public;
grant execute on function public.exercise_progression(uuid, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 10. Update public.today_overview(p_local_date) — adds fitness_today & fitness_week
-- Keeps 100% of existing F1 fields intact (single aggregated query for /hoy).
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
    'fitness_week', v_fitness_week
  );
end;
$$;

revoke all on function public.today_overview(date) from public;
grant execute on function public.today_overview(date) to authenticated;
