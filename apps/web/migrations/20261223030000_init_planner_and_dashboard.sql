-- F1 Planner & Dashboard schema: cycles, cycle_goals, boards, board_columns, tasks,
-- checklist_items, schedule_blocks, schedule_exceptions, habits, habit_logs, daily_checkins
-- + RPCs: ensure_default_board, agenda_range, move_schedule_block, daily_score_breakdown,
--   habit_streaks, today_overview
-- Security: RLS enabled on all tables, owner_id = (select auth.uid()), zero anon grants,
--   all RPCs SECURITY INVOKER with search_path = ''.

-- ---------------------------------------------------------------------------
-- 1. public.cycles
-- ---------------------------------------------------------------------------
create table public.cycles (
  id          uuid primary key default gen_random_uuid(),
  owner_id    text not null default auth.uid() references auth."user"(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 120),
  starts_on   date not null,
  ends_on     date not null,
  status      text not null default 'active' check (status in ('active', 'completed', 'archived')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  archived_at timestamptz,
  constraint cycles_date_range_valid check (ends_on >= starts_on)
);

create index cycles_owner_status_idx on public.cycles (owner_id, status);

alter table public.cycles enable row level security;

create policy "cycles_select_own" on public.cycles
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "cycles_insert_own" on public.cycles
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "cycles_update_own" on public.cycles
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "cycles_delete_own" on public.cycles
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.cycles to authenticated;

create trigger cycles_touch_updated_at
  before update on public.cycles
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 2. public.cycle_goals
-- ---------------------------------------------------------------------------
create table public.cycle_goals (
  id           uuid primary key default gen_random_uuid(),
  owner_id     text not null default auth.uid() references auth."user"(id) on delete cascade,
  cycle_id     uuid not null references public.cycles(id) on delete cascade,
  title        text not null check (char_length(title) between 1 and 200),
  category_id  uuid references public.life_categories(id) on delete set null,
  priority     smallint not null default 1 check (priority between 1 and 3),
  progress_pct smallint not null default 0 check (progress_pct between 0 and 100),
  notes        text not null default '' check (char_length(notes) <= 10000),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index cycle_goals_owner_idx on public.cycle_goals (owner_id);
create index cycle_goals_cycle_idx on public.cycle_goals (cycle_id, priority);
create index cycle_goals_category_idx on public.cycle_goals (category_id);

alter table public.cycle_goals enable row level security;

create policy "cycle_goals_select_own" on public.cycle_goals
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "cycle_goals_insert_own" on public.cycle_goals
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "cycle_goals_update_own" on public.cycle_goals
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "cycle_goals_delete_own" on public.cycle_goals
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.cycle_goals to authenticated;

create trigger cycle_goals_touch_updated_at
  before update on public.cycle_goals
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 3. public.boards
-- ---------------------------------------------------------------------------
create table public.boards (
  id          uuid primary key default gen_random_uuid(),
  owner_id    text not null default auth.uid() references auth."user"(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 100),
  category_id uuid references public.life_categories(id) on delete set null,
  position    smallint not null default 0 check (position >= 0),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  archived_at timestamptz
);

create index boards_owner_pos_idx on public.boards (owner_id, position);
create index boards_category_idx on public.boards (category_id);

alter table public.boards enable row level security;

create policy "boards_select_own" on public.boards
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "boards_insert_own" on public.boards
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "boards_update_own" on public.boards
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "boards_delete_own" on public.boards
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.boards to authenticated;

create trigger boards_touch_updated_at
  before update on public.boards
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 4. public.board_columns
-- ---------------------------------------------------------------------------
create table public.board_columns (
  id         uuid primary key default gen_random_uuid(),
  owner_id   text not null default auth.uid() references auth."user"(id) on delete cascade,
  board_id   uuid not null references public.boards(id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 80),
  position   smallint not null default 0 check (position >= 0),
  is_done    boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index board_columns_owner_idx on public.board_columns (owner_id);
create index board_columns_board_pos_idx on public.board_columns (board_id, position);

alter table public.board_columns enable row level security;

create policy "board_columns_select_own" on public.board_columns
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "board_columns_insert_own" on public.board_columns
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "board_columns_update_own" on public.board_columns
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "board_columns_delete_own" on public.board_columns
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.board_columns to authenticated;

create trigger board_columns_touch_updated_at
  before update on public.board_columns
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 5. public.tasks
-- ---------------------------------------------------------------------------
create table public.tasks (
  id            uuid primary key default gen_random_uuid(),
  owner_id      text not null default auth.uid() references auth."user"(id) on delete cascade,
  board_id      uuid not null references public.boards(id) on delete cascade,
  column_id     uuid not null references public.board_columns(id) on delete cascade,
  cycle_goal_id uuid references public.cycle_goals(id) on delete set null,
  category_id   uuid references public.life_categories(id) on delete set null,
  title         text not null check (char_length(title) between 1 and 200),
  notes_md      text not null default '' check (char_length(notes_md) <= 10000),
  priority      smallint not null default 2 check (priority between 1 and 4),
  due_at        timestamptz,
  planned_date  date,
  estimate_min  smallint check (estimate_min is null or estimate_min between 1 and 1440),
  position      numeric not null default 1000,
  completed_at  timestamptz,
  rrule         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  archived_at   timestamptz
);

create index tasks_owner_planned_idx on public.tasks (owner_id, planned_date) where archived_at is null;
create index tasks_board_col_pos_idx on public.tasks (board_id, column_id, position);
create index tasks_column_idx on public.tasks (column_id);
create index tasks_cycle_goal_idx on public.tasks (cycle_goal_id);
create index tasks_category_idx on public.tasks (category_id);

alter table public.tasks enable row level security;

create policy "tasks_select_own" on public.tasks
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "tasks_insert_own" on public.tasks
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "tasks_update_own" on public.tasks
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "tasks_delete_own" on public.tasks
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.tasks to authenticated;

create trigger tasks_touch_updated_at
  before update on public.tasks
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 6. public.checklist_items
-- ---------------------------------------------------------------------------
create table public.checklist_items (
  id         uuid primary key default gen_random_uuid(),
  owner_id   text not null default auth.uid() references auth."user"(id) on delete cascade,
  task_id    uuid not null references public.tasks(id) on delete cascade,
  text       text not null check (char_length(text) between 1 and 200),
  done       boolean not null default false,
  position   smallint not null default 0 check (position >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index checklist_items_owner_idx on public.checklist_items (owner_id);
create index checklist_items_task_pos_idx on public.checklist_items (task_id, position);

alter table public.checklist_items enable row level security;

create policy "checklist_items_select_own" on public.checklist_items
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "checklist_items_insert_own" on public.checklist_items
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "checklist_items_update_own" on public.checklist_items
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "checklist_items_delete_own" on public.checklist_items
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.checklist_items to authenticated;

create trigger checklist_items_touch_updated_at
  before update on public.checklist_items
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 7. public.schedule_blocks
-- ---------------------------------------------------------------------------
create table public.schedule_blocks (
  id                uuid primary key default gen_random_uuid(),
  owner_id          text not null default auth.uid() references auth."user"(id) on delete cascade,
  title             text not null check (char_length(title) between 1 and 200),
  category_id       uuid references public.life_categories(id) on delete set null,
  weekdays          smallint[] not null default '{}',
  local_date        date,
  task_id           uuid references public.tasks(id) on delete set null,
  start_time        time not null,
  end_time          time not null,
  crosses_midnight  boolean not null default false,
  is_key_block      boolean not null default false,
  notes             text not null default '' check (char_length(notes) <= 10000),
  location          text not null default '' check (char_length(location) <= 200),
  valid_from        date,
  valid_until       date,
  remind_min_before smallint check (remind_min_before is null or remind_min_before between 0 and 1440),
  is_flexible       boolean not null default true,
  position          smallint not null default 0 check (position >= 0),
  completed_at      timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  archived_at       timestamptz,
  constraint schedule_blocks_recurrence_xor check (
    (cardinality(weekdays) > 0 and local_date is null)
    or (cardinality(weekdays) = 0 and local_date is not null)
  ),
  constraint schedule_blocks_weekdays_valid check (
    weekdays <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]
  ),
  constraint schedule_blocks_time_valid check (end_time > start_time or crosses_midnight),
  constraint schedule_blocks_valid_window check (
    valid_until is null or valid_from is null or valid_until >= valid_from
  )
);

create index schedule_blocks_owner_idx on public.schedule_blocks (owner_id) where archived_at is null;
create index schedule_blocks_owner_date_idx on public.schedule_blocks (owner_id, local_date) where local_date is not null and archived_at is null;
create index schedule_blocks_category_idx on public.schedule_blocks (category_id);
create index schedule_blocks_task_idx on public.schedule_blocks (task_id);

alter table public.schedule_blocks enable row level security;

create policy "schedule_blocks_select_own" on public.schedule_blocks
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "schedule_blocks_insert_own" on public.schedule_blocks
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "schedule_blocks_update_own" on public.schedule_blocks
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "schedule_blocks_delete_own" on public.schedule_blocks
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.schedule_blocks to authenticated;

create trigger schedule_blocks_touch_updated_at
  before update on public.schedule_blocks
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 8. public.schedule_exceptions
-- ---------------------------------------------------------------------------
create table public.schedule_exceptions (
  id             uuid primary key default gen_random_uuid(),
  owner_id       text not null default auth.uid() references auth."user"(id) on delete cascade,
  block_id       uuid not null references public.schedule_blocks(id) on delete cascade,
  local_date     date not null,
  kind           text not null check (kind in ('skip', 'override')),
  override_start time,
  override_end   time,
  override_title text check (override_title is null or char_length(override_title) between 1 and 200),
  override_date  date,
  completed_at   timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint schedule_exceptions_block_date_unique unique (block_id, local_date),
  constraint schedule_exceptions_override_time_valid check (
    override_start is null or override_end is null or override_end > override_start
  )
);

create index schedule_exceptions_owner_date_idx on public.schedule_exceptions (owner_id, local_date);
create index schedule_exceptions_owner_override_date_idx on public.schedule_exceptions (owner_id, override_date) where override_date is not null;
create index schedule_exceptions_block_idx on public.schedule_exceptions (block_id);

alter table public.schedule_exceptions enable row level security;

create policy "schedule_exceptions_select_own" on public.schedule_exceptions
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "schedule_exceptions_insert_own" on public.schedule_exceptions
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "schedule_exceptions_update_own" on public.schedule_exceptions
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "schedule_exceptions_delete_own" on public.schedule_exceptions
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.schedule_exceptions to authenticated;

create trigger schedule_exceptions_touch_updated_at
  before update on public.schedule_exceptions
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 9. public.habits
-- ---------------------------------------------------------------------------
create table public.habits (
  id            uuid primary key default gen_random_uuid(),
  owner_id      text not null default auth.uid() references auth."user"(id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 140),
  category_id   uuid references public.life_categories(id) on delete set null,
  polarity      text not null check (polarity in ('build', 'avoid')),
  kind          text not null default 'check' check (kind in ('check', 'count', 'duration')),
  target_value  numeric(8,2) not null default 1 check (target_value > 0),
  unit          text not null default '' check (char_length(unit) <= 32),
  weekdays      smallint[] not null default array[1, 2, 3, 4, 5, 6, 7]::smallint[]
                check (cardinality(weekdays) > 0 and weekdays <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]),
  rrule         text not null default 'DAILY',
  remind_at     time,
  points_weight smallint not null default 3 check (points_weight between 1 and 5),
  start_date    date not null default current_date,
  position      smallint not null default 0 check (position >= 0),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  archived_at   timestamptz
);

create index habits_owner_pos_idx on public.habits (owner_id, position) where archived_at is null;
create index habits_category_idx on public.habits (category_id);

alter table public.habits enable row level security;

create policy "habits_select_own" on public.habits
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "habits_insert_own" on public.habits
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "habits_update_own" on public.habits
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "habits_delete_own" on public.habits
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.habits to authenticated;

create trigger habits_touch_updated_at
  before update on public.habits
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 10. public.habit_logs
-- ---------------------------------------------------------------------------
create table public.habit_logs (
  id         uuid primary key default gen_random_uuid(),
  owner_id   text not null default auth.uid() references auth."user"(id) on delete cascade,
  habit_id   uuid not null references public.habits(id) on delete cascade,
  local_date date not null,
  status     text not null check (status in ('done', 'skipped', 'relapsed')),
  value      numeric(8,2),
  note       text not null default '' check (char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint habit_logs_habit_date_unique unique (habit_id, local_date)
);

create index habit_logs_owner_date_idx on public.habit_logs (owner_id, local_date);
create index habit_logs_habit_date_idx on public.habit_logs (habit_id, local_date desc);

alter table public.habit_logs enable row level security;

create policy "habit_logs_select_own" on public.habit_logs
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "habit_logs_insert_own" on public.habit_logs
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "habit_logs_update_own" on public.habit_logs
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "habit_logs_delete_own" on public.habit_logs
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.habit_logs to authenticated;

create trigger habit_logs_touch_updated_at
  before update on public.habit_logs
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 11. public.daily_checkins
-- ---------------------------------------------------------------------------
create table public.daily_checkins (
  id              uuid primary key default gen_random_uuid(),
  owner_id        text not null default auth.uid() references auth."user"(id) on delete cascade,
  local_date      date not null,
  score           smallint not null check (score between 0 and 100),
  score_breakdown jsonb not null default '{}'::jsonb check (jsonb_typeof(score_breakdown) = 'object'),
  mood            smallint check (mood is null or mood between 1 and 5),
  energy          smallint check (energy is null or energy between 1 and 5),
  sleep_hours     numeric(3,1) check (sleep_hours is null or (sleep_hours >= 0 and sleep_hours <= 24)),
  wins_note       text not null default '' check (char_length(wins_note) <= 4000),
  improve_note    text not null default '' check (char_length(improve_note) <= 4000),
  checked_in_at   timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint daily_checkins_owner_date_unique unique (owner_id, local_date)
);

create index daily_checkins_owner_date_idx on public.daily_checkins (owner_id, local_date desc);

alter table public.daily_checkins enable row level security;

create policy "daily_checkins_select_own" on public.daily_checkins
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "daily_checkins_insert_own" on public.daily_checkins
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "daily_checkins_update_own" on public.daily_checkins
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "daily_checkins_delete_own" on public.daily_checkins
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.daily_checkins to authenticated;

create trigger daily_checkins_touch_updated_at
  before update on public.daily_checkins
  for each row execute function private.touch_updated_at();

-- ===========================================================================
-- RPC FUNCTIONS (all SECURITY INVOKER, search_path = '', authenticated only)
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- public.ensure_default_board()
-- ---------------------------------------------------------------------------
create or replace function public.ensure_default_board()
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid text;
  v_board_id uuid;
  v_result jsonb;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.boards where owner_id = v_uid and archived_at is null
  ) then
    insert into public.boards (owner_id, name, position)
    values (v_uid, 'Personal', 0)
    returning id into v_board_id;

    insert into public.board_columns (owner_id, board_id, name, position, is_done)
    values
      (v_uid, v_board_id, 'Por hacer',   1, false),
      (v_uid, v_board_id, 'En progreso', 2, false),
      (v_uid, v_board_id, 'Hecho',       3, true);
  end if;

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', b.id,
        'owner_id', b.owner_id,
        'name', b.name,
        'category_id', b.category_id,
        'position', b.position,
        'created_at', b.created_at,
        'updated_at', b.updated_at,
        'archived_at', b.archived_at,
        'columns', coalesce((
          select pg_catalog.jsonb_agg(
            pg_catalog.jsonb_build_object(
              'id', c.id,
              'board_id', c.board_id,
              'name', c.name,
              'position', c.position,
              'is_done', c.is_done
            ) order by c.position asc, c.created_at asc
          )
          from public.board_columns c
          where c.board_id = b.id and c.owner_id = v_uid
        ), '[]'::jsonb)
      ) order by b.position asc, b.created_at asc
    ),
    '[]'::jsonb
  )
  into v_result
  from public.boards b
  where b.owner_id = v_uid and b.archived_at is null;

  return v_result;
end;
$$;

revoke all on function public.ensure_default_board() from public;
grant execute on function public.ensure_default_board() to authenticated;

-- ---------------------------------------------------------------------------
-- public.agenda_range(p_from_date, p_to_date)
-- ---------------------------------------------------------------------------
create or replace function public.agenda_range(p_from_date date, p_to_date date)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid text;
  v_result jsonb;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_to_date < p_from_date then
    raise exception 'Invalid date range' using errcode = '22023';
  end if;

  if (p_to_date - p_from_date) > 62 then
    raise exception 'Date range exceeds 62 days' using errcode = '22023';
  end if;

  with days as (
    select d::date as day_date
    from pg_catalog.generate_series(p_from_date, p_to_date, interval '1 day') as d
  ),
  recurring_in_range as (
    select
      b.id as block_id,
      coalesce(e.override_date, d.day_date) as local_date,
      d.day_date as original_date,
      true as is_recurring,
      coalesce(e.override_title, b.title) as title,
      b.category_id,
      c.slug as category_slug,
      c.name as category_name,
      c.icon as category_icon,
      c.color_token as category_color_token,
      b.weekdays,
      b.task_id,
      t.title as task_title,
      t.completed_at as task_completed_at,
      coalesce(e.override_start, b.start_time) as start_time,
      coalesce(e.override_end, b.end_time) as end_time,
      case when e.override_start is not null and e.override_end is not null then false else b.crosses_midnight end as crosses_midnight,
      b.is_key_block,
      b.notes,
      b.location,
      b.is_flexible,
      b.remind_min_before,
      e.completed_at,
      (e.id is not null and e.kind = 'override') as is_override
    from public.schedule_blocks b
    join days d
      on pg_catalog.extract(isodow from d.day_date)::smallint = any(b.weekdays)
    left join public.schedule_exceptions e
      on e.block_id = b.id
      and e.owner_id = v_uid
      and e.local_date = d.day_date
    left join public.life_categories c
      on c.id = b.category_id and c.owner_id = v_uid
    left join public.tasks t
      on t.id = b.task_id and t.owner_id = v_uid
    where b.owner_id = v_uid
      and b.archived_at is null
      and pg_catalog.cardinality(b.weekdays) > 0
      and (b.valid_from is null or d.day_date >= b.valid_from)
      and (b.valid_until is null or d.day_date <= b.valid_until)
      and (e.id is null or e.kind <> 'skip')
      and coalesce(e.override_date, d.day_date) between p_from_date and p_to_date
  ),
  moved_into_range as (
    select
      b.id as block_id,
      e.override_date as local_date,
      e.local_date as original_date,
      true as is_recurring,
      coalesce(e.override_title, b.title) as title,
      b.category_id,
      c.slug as category_slug,
      c.name as category_name,
      c.icon as category_icon,
      c.color_token as category_color_token,
      b.weekdays,
      b.task_id,
      t.title as task_title,
      t.completed_at as task_completed_at,
      coalesce(e.override_start, b.start_time) as start_time,
      coalesce(e.override_end, b.end_time) as end_time,
      case when e.override_start is not null and e.override_end is not null then false else b.crosses_midnight end as crosses_midnight,
      b.is_key_block,
      b.notes,
      b.location,
      b.is_flexible,
      b.remind_min_before,
      e.completed_at,
      true as is_override
    from public.schedule_exceptions e
    join public.schedule_blocks b
      on b.id = e.block_id and b.owner_id = v_uid
    left join public.life_categories c
      on c.id = b.category_id and c.owner_id = v_uid
    left join public.tasks t
      on t.id = b.task_id and t.owner_id = v_uid
    where e.owner_id = v_uid
      and e.kind = 'override'
      and e.override_date between p_from_date and p_to_date
      and (e.local_date < p_from_date or e.local_date > p_to_date)
      and b.archived_at is null
      and pg_catalog.cardinality(b.weekdays) > 0
  ),
  one_off_in_range as (
    select
      b.id as block_id,
      b.local_date,
      b.local_date as original_date,
      false as is_recurring,
      b.title,
      b.category_id,
      c.slug as category_slug,
      c.name as category_name,
      c.icon as category_icon,
      c.color_token as category_color_token,
      b.weekdays,
      b.task_id,
      t.title as task_title,
      t.completed_at as task_completed_at,
      b.start_time,
      b.end_time,
      b.crosses_midnight,
      b.is_key_block,
      b.notes,
      b.location,
      b.is_flexible,
      b.remind_min_before,
      b.completed_at,
      false as is_override
    from public.schedule_blocks b
    left join public.life_categories c
      on c.id = b.category_id and c.owner_id = v_uid
    left join public.tasks t
      on t.id = b.task_id and t.owner_id = v_uid
    where b.owner_id = v_uid
      and b.archived_at is null
      and pg_catalog.cardinality(b.weekdays) = 0
      and b.local_date between p_from_date and p_to_date
  ),
  combined as (
    select * from recurring_in_range
    union all
    select * from moved_into_range
    union all
    select * from one_off_in_range
  )
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'block_id', block_id,
        'local_date', local_date,
        'original_date', original_date,
        'is_recurring', is_recurring,
        'title', title,
        'category_id', category_id,
        'category_slug', category_slug,
        'category_name', category_name,
        'category_icon', category_icon,
        'category_color_token', category_color_token,
        'weekdays', weekdays,
        'task_id', task_id,
        'task_title', task_title,
        'task_completed_at', task_completed_at,
        'start_time', pg_catalog.to_char(start_time, 'HH24:MI'),
        'end_time', pg_catalog.to_char(end_time, 'HH24:MI'),
        'crosses_midnight', crosses_midnight,
        'is_key_block', is_key_block,
        'notes', notes,
        'location', location,
        'is_flexible', is_flexible,
        'remind_min_before', remind_min_before,
        'completed_at', completed_at,
        'is_override', is_override
      ) order by local_date asc, start_time asc, title asc
    ),
    '[]'::jsonb
  )
  into v_result
  from combined;

  return v_result;
end;
$$;

revoke all on function public.agenda_range(date, date) from public;
grant execute on function public.agenda_range(date, date) to authenticated;

-- ---------------------------------------------------------------------------
-- public.move_schedule_block(...)
-- ---------------------------------------------------------------------------
create or replace function public.move_schedule_block(
  p_block_id uuid,
  p_scope text,
  p_local_date date,
  p_new_weekday smallint,
  p_new_start time,
  p_new_end time,
  p_new_date date default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid text;
  v_block public.schedule_blocks;
  v_old_weekday smallint;
  v_new_weekdays smallint[];
  v_target_date date;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_scope not in ('day', 'series') then
    raise exception 'Scope must be day or series' using errcode = '22023';
  end if;

  if p_new_end <= p_new_start then
    raise exception 'end_time must be after start_time' using errcode = '22023';
  end if;

  select * into v_block
  from public.schedule_blocks
  where id = p_block_id and owner_id = v_uid and archived_at is null;

  if not found then
    raise exception 'Schedule block not found' using errcode = 'P0002';
  end if;

  v_target_date := coalesce(p_new_date, p_local_date);

  if pg_catalog.cardinality(v_block.weekdays) = 0 then
    update public.schedule_blocks
    set local_date = v_target_date,
        start_time = p_new_start,
        end_time = p_new_end,
        crosses_midnight = false
    where id = p_block_id and owner_id = v_uid;

    return pg_catalog.jsonb_build_object('ok', true, 'mode', 'one_off', 'block_id', p_block_id);
  end if;

  if p_scope = 'day' then
    insert into public.schedule_exceptions (
      owner_id, block_id, local_date, kind, override_start, override_end, override_date
    )
    values (
      v_uid, p_block_id, p_local_date, 'override', p_new_start, p_new_end, v_target_date
    )
    on conflict (block_id, local_date) do update
      set kind = 'override',
          override_start = excluded.override_start,
          override_end = excluded.override_end,
          override_date = excluded.override_date;

    return pg_catalog.jsonb_build_object('ok', true, 'mode', 'override', 'block_id', p_block_id);
  end if;

  -- p_scope = 'series'
  v_old_weekday := pg_catalog.extract(isodow from p_local_date)::smallint;
  if p_new_weekday between 1 and 7 and p_new_weekday <> v_old_weekday then
    select pg_catalog.array_agg(distinct wd order by wd)
    into v_new_weekdays
    from (
      select case when w = v_old_weekday then p_new_weekday else w end as wd
      from pg_catalog.unnest(v_block.weekdays) as w
    ) sub;
  else
    v_new_weekdays := v_block.weekdays;
  end if;

  update public.schedule_blocks
  set start_time = p_new_start,
      end_time = p_new_end,
      crosses_midnight = false,
      weekdays = v_new_weekdays
  where id = p_block_id and owner_id = v_uid;

  return pg_catalog.jsonb_build_object('ok', true, 'mode', 'series', 'block_id', p_block_id);
end;
$$;

revoke all on function public.move_schedule_block(uuid, text, date, smallint, time, time, date) from public;
grant execute on function public.move_schedule_block(uuid, text, date, smallint, time, time, date) to authenticated;

-- ---------------------------------------------------------------------------
-- public.daily_score_breakdown(p_local_date)
-- ---------------------------------------------------------------------------
create or replace function public.daily_score_breakdown(p_local_date date)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid text;
  v_weights jsonb;
  v_w_build numeric;
  v_w_avoid numeric;
  v_w_blocks numeric;
  v_w_lifestyle numeric;
  v_isodow smallint;
  v_build_done numeric := 0;
  v_build_total numeric := 0;
  v_avoid_done numeric := 0;
  v_avoid_total numeric := 0;
  v_blocks_done numeric := 0;
  v_blocks_total numeric := 0;
  v_lifestyle_done numeric := 0;
  v_lifestyle_total numeric := 0;
  v_active_weight numeric := 0;
  v_weighted_sum numeric := 0;
  v_total_score integer := 0;
  v_agenda jsonb;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select score_weights into v_weights
  from public.profiles
  where owner_id = v_uid;

  v_weights := coalesce(v_weights, '{"build":40,"avoid":25,"blocks":25,"lifestyle":10}'::jsonb);
  v_w_build := greatest(0, coalesce((v_weights->>'build')::numeric, 40));
  v_w_avoid := greatest(0, coalesce((v_weights->>'avoid')::numeric, 25));
  v_w_blocks := greatest(0, coalesce((v_weights->>'blocks')::numeric, 25));
  v_w_lifestyle := greatest(0, coalesce((v_weights->>'lifestyle')::numeric, 10));

  v_isodow := pg_catalog.extract(isodow from p_local_date)::smallint;

  select
    coalesce(sum(case when l.status = 'done' then h.points_weight else 0 end), 0),
    coalesce(sum(h.points_weight), 0)
  into v_build_done, v_build_total
  from public.habits h
  left join public.habit_logs l
    on l.habit_id = h.id and l.local_date = p_local_date and l.owner_id = v_uid
  where h.owner_id = v_uid
    and h.archived_at is null
    and h.polarity = 'build'
    and h.start_date <= p_local_date
    and v_isodow = any(h.weekdays)
    and coalesce(l.status, '') <> 'skipped';

  select
    coalesce(sum(case when l.status = 'done' then h.points_weight else 0 end), 0),
    coalesce(sum(h.points_weight), 0)
  into v_avoid_done, v_avoid_total
  from public.habits h
  left join public.habit_logs l
    on l.habit_id = h.id and l.local_date = p_local_date and l.owner_id = v_uid
  where h.owner_id = v_uid
    and h.archived_at is null
    and h.polarity = 'avoid'
    and h.start_date <= p_local_date
    and v_isodow = any(h.weekdays)
    and coalesce(l.status, '') <> 'skipped';

  v_agenda := public.agenda_range(p_local_date, p_local_date);

  select
    coalesce(sum(case when (elem->>'completed_at') is not null then 1 else 0 end), 0),
    count(*)
  into v_blocks_done, v_blocks_total
  from pg_catalog.jsonb_array_elements(v_agenda) as elem
  where coalesce((elem->>'is_key_block')::boolean, false) = true;

  if v_build_total > 0 and v_w_build > 0 then
    v_active_weight := v_active_weight + v_w_build;
    v_weighted_sum := v_weighted_sum + (v_build_done / v_build_total) * v_w_build;
  end if;

  if v_avoid_total > 0 and v_w_avoid > 0 then
    v_active_weight := v_active_weight + v_w_avoid;
    v_weighted_sum := v_weighted_sum + (v_avoid_done / v_avoid_total) * v_w_avoid;
  end if;

  if v_blocks_total > 0 and v_w_blocks > 0 then
    v_active_weight := v_active_weight + v_w_blocks;
    v_weighted_sum := v_weighted_sum + (v_blocks_done / v_blocks_total) * v_w_blocks;
  end if;

  if v_lifestyle_total > 0 and v_w_lifestyle > 0 then
    v_active_weight := v_active_weight + v_w_lifestyle;
    v_weighted_sum := v_weighted_sum + (v_lifestyle_done / v_lifestyle_total) * v_w_lifestyle;
  end if;

  if v_active_weight > 0 then
    v_total_score := pg_catalog.round((v_weighted_sum / v_active_weight) * 100)::integer;
    v_total_score := least(100, greatest(0, v_total_score));
  else
    v_total_score := 0;
  end if;

  return pg_catalog.jsonb_build_object(
    'total', v_total_score,
    'normalized', (v_active_weight > 0 and v_active_weight < (v_w_build + v_w_avoid + v_w_blocks + v_w_lifestyle)),
    'active_weight', v_active_weight,
    'buckets', pg_catalog.jsonb_build_object(
      'build', pg_catalog.jsonb_build_object(
        'weight', v_w_build,
        'effective_weight', case when v_build_total > 0 and v_active_weight > 0 then pg_catalog.round((v_w_build / v_active_weight) * 100, 1) else 0 end,
        'earned', v_build_done,
        'possible', v_build_total,
        'points', case when v_build_total > 0 and v_active_weight > 0 then pg_catalog.round(((v_build_done / v_build_total) * v_w_build / v_active_weight) * 100, 1) else 0 end
      ),
      'avoid', pg_catalog.jsonb_build_object(
        'weight', v_w_avoid,
        'effective_weight', case when v_avoid_total > 0 and v_active_weight > 0 then pg_catalog.round((v_w_avoid / v_active_weight) * 100, 1) else 0 end,
        'earned', v_avoid_done,
        'possible', v_avoid_total,
        'points', case when v_avoid_total > 0 and v_active_weight > 0 then pg_catalog.round(((v_avoid_done / v_avoid_total) * v_w_avoid / v_active_weight) * 100, 1) else 0 end
      ),
      'blocks', pg_catalog.jsonb_build_object(
        'weight', v_w_blocks,
        'effective_weight', case when v_blocks_total > 0 and v_active_weight > 0 then pg_catalog.round((v_w_blocks / v_active_weight) * 100, 1) else 0 end,
        'earned', v_blocks_done,
        'possible', v_blocks_total,
        'points', case when v_blocks_total > 0 and v_active_weight > 0 then pg_catalog.round(((v_blocks_done / v_blocks_total) * v_w_blocks / v_active_weight) * 100, 1) else 0 end
      ),
      'lifestyle', pg_catalog.jsonb_build_object(
        'weight', v_w_lifestyle,
        'effective_weight', 0,
        'earned', v_lifestyle_done,
        'possible', v_lifestyle_total,
        'points', 0
      )
    )
  );
end;
$$;

revoke all on function public.daily_score_breakdown(date) from public;
grant execute on function public.daily_score_breakdown(date) to authenticated;

-- ---------------------------------------------------------------------------
-- public.habit_streaks(p_reference_date)
-- ---------------------------------------------------------------------------
create or replace function public.habit_streaks(p_reference_date date)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid text;
  v_habit record;
  v_day date;
  v_status text;
  v_start date;
  v_current integer;
  v_best integer;
  v_running integer;
  v_done_30 integer;
  v_sched_30 integer;
  v_done_60 integer;
  v_sched_60 integer;
  v_items jsonb := '[]'::jsonb;
  v_streak_open boolean;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  for v_habit in
    select id, weekdays, start_date
    from public.habits
    where owner_id = v_uid and archived_at is null
    order by position asc, created_at asc
  loop
    v_start := greatest(v_habit.start_date, p_reference_date - 365);
    v_current := 0;
    v_best := 0;
    v_running := 0;
    v_done_30 := 0;
    v_sched_30 := 0;
    v_done_60 := 0;
    v_sched_60 := 0;
    v_streak_open := true;

    -- Forward pass for best_streak and 30d/60d rates
    for v_day in
      select d::date
      from pg_catalog.generate_series(v_start, p_reference_date, interval '1 day') as d
    loop
      if pg_catalog.extract(isodow from v_day)::smallint = any(v_habit.weekdays) then
        select status into v_status
        from public.habit_logs
        where habit_id = v_habit.id and local_date = v_day and owner_id = v_uid;

        if v_status = 'done' then
          v_running := v_running + 1;
          if v_running > v_best then
            v_best := v_running;
          end if;
          if v_day >= p_reference_date - 29 then
            v_done_30 := v_done_30 + 1;
            v_sched_30 := v_sched_30 + 1;
          end if;
          if v_day >= p_reference_date - 59 then
            v_done_60 := v_done_60 + 1;
            v_sched_60 := v_sched_60 + 1;
          end if;
        elsif v_status = 'skipped' then
          -- Skipped preserves running streak and is excluded from denominator
          null;
        else
          -- Pending today does not reset past best; relapsed or missing past day resets
          if v_day < p_reference_date or v_status = 'relapsed' then
            v_running := 0;
            if v_day >= p_reference_date - 29 then
              v_sched_30 := v_sched_30 + 1;
            end if;
            if v_day >= p_reference_date - 59 then
              v_sched_60 := v_sched_60 + 1;
            end if;
          end if;
        end if;
      end if;
    end loop;

    -- Backward pass for current_streak
    v_day := p_reference_date;
    while v_day >= v_start and v_streak_open loop
      if pg_catalog.extract(isodow from v_day)::smallint = any(v_habit.weekdays) then
        select status into v_status
        from public.habit_logs
        where habit_id = v_habit.id and local_date = v_day and owner_id = v_uid;

        if v_status = 'done' then
          v_current := v_current + 1;
        elsif v_status = 'skipped' then
          null;
        elsif v_day = p_reference_date and v_status is null then
          -- Pending today keeps yesterday's streak alive
          null;
        else
          v_streak_open := false;
        end if;
      end if;
      v_day := v_day - 1;
    end loop;

    v_items := v_items || pg_catalog.jsonb_build_object(
      'habit_id', v_habit.id,
      'current_streak', v_current,
      'best_streak', v_best,
      'done_30d', v_done_30,
      'scheduled_30d', v_sched_30,
      'rate_30d', case when v_sched_30 > 0 then pg_catalog.round((v_done_30::numeric / v_sched_30) * 100)::integer else 0 end,
      'done_60d', v_done_60,
      'scheduled_60d', v_sched_60,
      'rate_60d', case when v_sched_60 > 0 then pg_catalog.round((v_done_60::numeric / v_sched_60) * 100)::integer else 0 end
    );
  end loop;

  return v_items;
end;
$$;

revoke all on function public.habit_streaks(date) from public;
grant execute on function public.habit_streaks(date) to authenticated;

-- ---------------------------------------------------------------------------
-- public.today_overview(p_local_date)
-- Single RPC powering /hoy (cost rule: 1 aggregated query)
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

  v_isodow := pg_catalog.extract(isodow from p_local_date)::smallint;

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
    'heatmap', v_heatmap
  );
end;
$$;

revoke all on function public.today_overview(date) from public;
grant execute on function public.today_overview(date) to authenticated;
