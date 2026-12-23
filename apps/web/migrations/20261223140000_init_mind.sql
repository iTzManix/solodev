-- F5 Mind schema:
--   books, reading_sessions, book_notes, journal_entries, meditation_sessions
-- + profiles columns:
--   reading_habit_id, meditation_habit_id (optional explicit habit linking)
-- + RPCs:
--   log_reading_session(...)
--   log_meditation_session(...)
--   mind_overview(date)
--   today_overview(date) [updated to add mind_today]
--
-- Security: RLS enabled on all tables, owner_id = (select auth.uid()), zero anon grants,
--   every FK column has its own non-partial covering index (leading FK column),
--   all RPCs are SECURITY INVOKER with search_path = ''.
-- NOTE: Never qualify extract(...) as pg_catalog.extract(...) in PostgreSQL.

-- ---------------------------------------------------------------------------
-- 1. Extend public.profiles with explicit optional habit links
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column if not exists reading_habit_id uuid references public.habits(id) on delete set null;

alter table public.profiles
  add column if not exists meditation_habit_id uuid references public.habits(id) on delete set null;

create index if not exists profiles_reading_habit_idx
  on public.profiles (reading_habit_id);

create index if not exists profiles_meditation_habit_idx
  on public.profiles (meditation_habit_id);

-- ---------------------------------------------------------------------------
-- 2. public.books
-- ---------------------------------------------------------------------------
create table public.books (
  id            uuid primary key default gen_random_uuid(),
  owner_id      text not null default auth.uid() references auth."user"(id) on delete cascade,
  title         text not null check (pg_catalog.char_length(pg_catalog.btrim(title)) between 1 and 200),
  author        text not null default '' check (pg_catalog.char_length(author) <= 200),
  total_pages   integer check (total_pages is null or total_pages between 1 and 20000),
  current_page  integer not null default 0 check (current_page between 0 and 20000),
  status        text not null default 'to_read' check (status in ('to_read', 'reading', 'finished', 'dropped')),
  position      numeric not null default 1000,
  reading_order smallint check (reading_order is null or reading_order between 1 and 999),
  cycle_id      uuid references public.cycles(id) on delete set null,
  started_on    date,
  finished_on   date,
  rating        smallint check (rating is null or rating between 1 and 5),
  notes         text not null default '' check (pg_catalog.char_length(notes) <= 10000),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  archived_at   timestamptz,
  constraint books_current_page_le_total check (total_pages is null or current_page <= total_pages)
);

create index books_owner_status_pos_idx on public.books (owner_id, status, position);
create index books_cycle_idx on public.books (cycle_id);

alter table public.books enable row level security;

create policy "books_select_own" on public.books
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "books_insert_own" on public.books
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "books_update_own" on public.books
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "books_delete_own" on public.books
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.books to authenticated;

create trigger books_touch_updated_at
  before update on public.books
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 3. public.reading_sessions
-- ---------------------------------------------------------------------------
create table public.reading_sessions (
  id         uuid primary key default gen_random_uuid(),
  owner_id   text not null default auth.uid() references auth."user"(id) on delete cascade,
  book_id    uuid not null references public.books(id) on delete cascade,
  started_at timestamptz not null default now(),
  local_date date not null,
  minutes    smallint not null check (minutes between 1 and 1440),
  page_from  integer not null default 0 check (page_from between 0 and 20000),
  page_to    integer not null default 0 check (page_to between 0 and 20000),
  pages_read integer generated always as (page_to - page_from) stored,
  note       text not null default '' check (pg_catalog.char_length(note) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reading_sessions_pages_valid check (page_to >= page_from)
);

create index reading_sessions_owner_date_idx on public.reading_sessions (owner_id, local_date desc, started_at desc);
create index reading_sessions_book_idx on public.reading_sessions (book_id, local_date desc);

alter table public.reading_sessions enable row level security;

create policy "reading_sessions_select_own" on public.reading_sessions
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "reading_sessions_insert_own" on public.reading_sessions
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "reading_sessions_update_own" on public.reading_sessions
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "reading_sessions_delete_own" on public.reading_sessions
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.reading_sessions to authenticated;

create trigger reading_sessions_touch_updated_at
  before update on public.reading_sessions
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 4. public.book_notes
-- ---------------------------------------------------------------------------
create table public.book_notes (
  id         uuid primary key default gen_random_uuid(),
  owner_id   text not null default auth.uid() references auth."user"(id) on delete cascade,
  book_id    uuid not null references public.books(id) on delete cascade,
  chapter    text not null default '' check (pg_catalog.char_length(chapter) <= 200),
  page       integer check (page is null or page between 0 and 20000),
  kind       text not null default 'idea' check (kind in ('quote', 'idea', 'summary')),
  content_md text not null check (pg_catalog.char_length(pg_catalog.btrim(content_md)) between 1 and 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index book_notes_owner_created_idx on public.book_notes (owner_id, created_at desc);
create index book_notes_book_idx on public.book_notes (book_id, created_at desc);

alter table public.book_notes enable row level security;

create policy "book_notes_select_own" on public.book_notes
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "book_notes_insert_own" on public.book_notes
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "book_notes_update_own" on public.book_notes
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "book_notes_delete_own" on public.book_notes
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.book_notes to authenticated;

create trigger book_notes_touch_updated_at
  before update on public.book_notes
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 5. public.journal_entries
-- ---------------------------------------------------------------------------
create table public.journal_entries (
  id            uuid primary key default gen_random_uuid(),
  owner_id      text not null default auth.uid() references auth."user"(id) on delete cascade,
  local_date    date not null,
  title         text not null default '' check (pg_catalog.char_length(title) <= 200),
  template_kind text not null default 'free' check (template_kind in ('free', 'reflection', 'daily_review', 'weekly_review')),
  content_md    text not null check (pg_catalog.char_length(pg_catalog.btrim(content_md)) between 1 and 50000),
  mood          smallint check (mood is null or mood between 1 and 5),
  energy        smallint check (energy is null or energy between 1 and 5),
  tags          text[] not null default '{}',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  archived_at   timestamptz
);

create index journal_entries_owner_date_idx on public.journal_entries (owner_id, local_date desc, created_at desc);

alter table public.journal_entries enable row level security;

create policy "journal_entries_select_own" on public.journal_entries
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "journal_entries_insert_own" on public.journal_entries
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "journal_entries_update_own" on public.journal_entries
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "journal_entries_delete_own" on public.journal_entries
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.journal_entries to authenticated;

create trigger journal_entries_touch_updated_at
  before update on public.journal_entries
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 6. public.meditation_sessions
-- ---------------------------------------------------------------------------
create table public.meditation_sessions (
  id         uuid primary key default gen_random_uuid(),
  owner_id   text not null default auth.uid() references auth."user"(id) on delete cascade,
  started_at timestamptz not null default now(),
  local_date date not null,
  minutes    smallint not null check (minutes between 1 and 600),
  technique  text not null default '' check (pg_catalog.char_length(technique) <= 100),
  note       text not null default '' check (pg_catalog.char_length(note) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index meditation_sessions_owner_date_idx on public.meditation_sessions (owner_id, local_date desc, started_at desc);

alter table public.meditation_sessions enable row level security;

create policy "meditation_sessions_select_own" on public.meditation_sessions
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "meditation_sessions_insert_own" on public.meditation_sessions
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "meditation_sessions_update_own" on public.meditation_sessions
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "meditation_sessions_delete_own" on public.meditation_sessions
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.meditation_sessions to authenticated;

create trigger meditation_sessions_touch_updated_at
  before update on public.meditation_sessions
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 7. RPC: public.log_reading_session(...)
-- Atomic insert + book progress update + optional linked reading habit sync.
-- ---------------------------------------------------------------------------
create or replace function public.log_reading_session(
  p_book_id uuid,
  p_started_at timestamptz,
  p_local_date date,
  p_minutes integer,
  p_page_from integer,
  p_page_to integer,
  p_note text default '',
  p_mark_finished boolean default false
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid text := auth.uid();
  v_book public.books;
  v_session public.reading_sessions;
  v_reading_habit_id uuid;
  v_habit public.habits;
  v_total_day_min integer := 0;
  v_habit_synced boolean := false;
  v_habit_name text := null;
  v_habit_target numeric(8, 2) := null;
  v_habit_unit text := null;
  v_next_page integer;
  v_next_status text;
  v_next_started_on date;
  v_next_finished_on date;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_minutes is null or p_minutes < 1 or p_minutes > 1440 then
    raise exception 'Minutes must be between 1 and 1440' using errcode = '22023';
  end if;

  if p_page_from is null or p_page_to is null or p_page_from < 0 or p_page_to < p_page_from then
    raise exception 'Invalid page range' using errcode = '22023';
  end if;

  select * into v_book
  from public.books b
  where b.id = p_book_id
    and b.owner_id = v_uid
    and b.archived_at is null
  for update;

  if not found then
    raise exception 'Book not found' using errcode = 'P0002';
  end if;

  if v_book.total_pages is not null and p_page_to > v_book.total_pages then
    raise exception 'Page exceeds book total pages' using errcode = '22023';
  end if;

  insert into public.reading_sessions (
    owner_id,
    book_id,
    started_at,
    local_date,
    minutes,
    page_from,
    page_to,
    note
  )
  values (
    v_uid,
    p_book_id,
    coalesce(p_started_at, pg_catalog.now()),
    p_local_date,
    p_minutes::smallint,
    p_page_from,
    p_page_to,
    coalesce(p_note, '')
  )
  returning * into v_session;

  v_next_page := greatest(v_book.current_page, p_page_to);
  v_next_status := v_book.status;
  v_next_started_on := v_book.started_on;
  v_next_finished_on := v_book.finished_on;

  if v_next_status = 'to_read' then
    v_next_status := 'reading';
    v_next_started_on := coalesce(v_next_started_on, p_local_date);
  elsif v_next_status = 'reading' then
    v_next_started_on := coalesce(v_next_started_on, p_local_date);
  end if;

  if coalesce(p_mark_finished, false) then
    v_next_status := 'finished';
    v_next_finished_on := coalesce(v_next_finished_on, p_local_date);
    if v_book.total_pages is not null then
      v_next_page := v_book.total_pages;
    end if;
  end if;

  update public.books
  set
    current_page = v_next_page,
    status = v_next_status,
    started_on = v_next_started_on,
    finished_on = v_next_finished_on
  where id = v_book.id
    and owner_id = v_uid
  returning * into v_book;

  select p.reading_habit_id into v_reading_habit_id
  from public.profiles p
  where p.owner_id = v_uid;

  if v_reading_habit_id is not null then
    select * into v_habit
    from public.habits h
    where h.id = v_reading_habit_id
      and h.owner_id = v_uid
      and h.archived_at is null
      and h.polarity = 'build';

    if found then
      v_habit_name := v_habit.name;
      v_habit_target := v_habit.target_value;
      v_habit_unit := v_habit.unit;

      select coalesce(sum(rs.minutes), 0)::integer into v_total_day_min
      from public.reading_sessions rs
      where rs.owner_id = v_uid
        and rs.local_date = p_local_date;

      if v_habit.kind = 'check' or v_total_day_min::numeric >= v_habit.target_value then
        insert into public.habit_logs (owner_id, habit_id, local_date, status, value)
        values (v_uid, v_habit.id, p_local_date, 'done', v_total_day_min::numeric)
        on conflict (habit_id, local_date) do update
          set status = 'done',
              value = excluded.value;
        v_habit_synced := true;
      end if;
    end if;
  end if;

  return pg_catalog.jsonb_build_object(
    'session', pg_catalog.to_jsonb(v_session),
    'book', pg_catalog.to_jsonb(v_book),
    'habit_synced', v_habit_synced,
    'habit_name', v_habit_name,
    'habit_current', v_total_day_min,
    'habit_target', v_habit_target,
    'habit_unit', v_habit_unit
  );
end;
$$;

revoke all on function public.log_reading_session(uuid, timestamptz, date, integer, integer, integer, text, boolean) from public;
grant execute on function public.log_reading_session(uuid, timestamptz, date, integer, integer, integer, text, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 8. RPC: public.log_meditation_session(...)
-- Atomic insert + optional linked meditation habit sync.
-- ---------------------------------------------------------------------------
create or replace function public.log_meditation_session(
  p_started_at timestamptz,
  p_local_date date,
  p_minutes integer,
  p_technique text default '',
  p_note text default ''
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid text := auth.uid();
  v_session public.meditation_sessions;
  v_meditation_habit_id uuid;
  v_habit public.habits;
  v_total_day_min integer := 0;
  v_habit_synced boolean := false;
  v_habit_name text := null;
  v_habit_target numeric(8, 2) := null;
  v_habit_unit text := null;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_minutes is null or p_minutes < 1 or p_minutes > 600 then
    raise exception 'Minutes must be between 1 and 600' using errcode = '22023';
  end if;

  insert into public.meditation_sessions (
    owner_id,
    started_at,
    local_date,
    minutes,
    technique,
    note
  )
  values (
    v_uid,
    coalesce(p_started_at, pg_catalog.now()),
    p_local_date,
    p_minutes::smallint,
    coalesce(p_technique, ''),
    coalesce(p_note, '')
  )
  returning * into v_session;

  select p.meditation_habit_id into v_meditation_habit_id
  from public.profiles p
  where p.owner_id = v_uid;

  if v_meditation_habit_id is not null then
    select * into v_habit
    from public.habits h
    where h.id = v_meditation_habit_id
      and h.owner_id = v_uid
      and h.archived_at is null
      and h.polarity = 'build';

    if found then
      v_habit_name := v_habit.name;
      v_habit_target := v_habit.target_value;
      v_habit_unit := v_habit.unit;

      select coalesce(sum(ms.minutes), 0)::integer into v_total_day_min
      from public.meditation_sessions ms
      where ms.owner_id = v_uid
        and ms.local_date = p_local_date;

      if v_habit.kind = 'check' or v_total_day_min::numeric >= v_habit.target_value then
        insert into public.habit_logs (owner_id, habit_id, local_date, status, value)
        values (v_uid, v_habit.id, p_local_date, 'done', v_total_day_min::numeric)
        on conflict (habit_id, local_date) do update
          set status = 'done',
              value = excluded.value;
        v_habit_synced := true;
      end if;
    end if;
  end if;

  return pg_catalog.jsonb_build_object(
    'session', pg_catalog.to_jsonb(v_session),
    'habit_synced', v_habit_synced,
    'habit_name', v_habit_name,
    'habit_current', v_total_day_min,
    'habit_target', v_habit_target,
    'habit_unit', v_habit_unit
  );
end;
$$;

revoke all on function public.log_meditation_session(timestamptz, date, integer, text, text) from public;
grant execute on function public.log_meditation_session(timestamptz, date, integer, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 9. RPC: public.mind_overview(p_reference_date date)
-- Aggregated query for /mente.
-- ---------------------------------------------------------------------------
create or replace function public.mind_overview(p_reference_date date)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid text := auth.uid();
  v_week_starts_on integer := 1;
  v_reading_habit_id uuid := null;
  v_meditation_habit_id uuid := null;
  v_isodow integer;
  v_week_start date;
  v_month_start date;
  v_active_cycle jsonb := null;
  v_available_habits jsonb := '[]'::jsonb;
  v_books jsonb := '[]'::jsonb;
  v_recent_sessions jsonb := '[]'::jsonb;
  v_recent_notes jsonb := '[]'::jsonb;
  v_daily_30d jsonb := '[]'::jsonb;
  v_pace_by_book jsonb := '[]'::jsonb;
  v_pace_by_week jsonb := '[]'::jsonb;
  v_reading_summary jsonb;
  v_meditation_summary jsonb;
  v_journal_summary jsonb;
  v_today_read_min integer := 0;
  v_today_read_pages integer := 0;
  v_min_7d integer := 0;
  v_min_30d integer := 0;
  v_pages_30d integer := 0;
  v_days_read_30d integer := 0;
  v_avg_ppm numeric(6, 2) := null;
  v_read_streak integer := 0;
  v_read_best_streak integer := 0;
  v_med_today_min integer := 0;
  v_med_week_min integer := 0;
  v_med_month_min integer := 0;
  v_med_total_sessions integer := 0;
  v_med_streak integer := 0;
  v_med_recent jsonb := '[]'::jsonb;
  v_journal_total integer := 0;
  v_journal_30d integer := 0;
  v_journal_last_date date := null;
  v_d date;
  v_prev_d date := null;
  v_run integer := 0;
  v_streak_open boolean := true;
  v_check_d date;
  v_has_activity boolean;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select
    case when p.week_starts_on in (1, 7) then p.week_starts_on else 1 end,
    p.reading_habit_id,
    p.meditation_habit_id
  into v_week_starts_on, v_reading_habit_id, v_meditation_habit_id
  from public.profiles p
  where p.owner_id = v_uid;

  if not found then
    v_week_starts_on := 1;
  end if;

  v_isodow := extract(isodow from p_reference_date)::integer;
  v_week_start := p_reference_date - ((v_isodow - v_week_starts_on + 7) % 7);
  v_month_start := pg_catalog.date_trunc('month', p_reference_date::timestamp)::date;

  -- Active cycle
  select pg_catalog.to_jsonb(cy)
  into v_active_cycle
  from public.cycles cy
  where cy.owner_id = v_uid and cy.status = 'active' and cy.archived_at is null
  order by cy.starts_on desc, cy.created_at desc
  limit 1;

  -- Available build habits for explicit linking
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', h.id,
        'name', h.name,
        'kind', h.kind,
        'target_value', h.target_value,
        'unit', h.unit
      ) order by h.position asc, h.created_at asc
    ),
    '[]'::jsonb
  )
  into v_available_habits
  from public.habits h
  where h.owner_id = v_uid
    and h.archived_at is null
    and h.polarity = 'build';

  -- Books enriched with reading stats and notes count
  with session_stats as (
    select
      rs.book_id,
      count(*)::integer as sessions_count,
      coalesce(sum(rs.minutes), 0)::integer as total_minutes,
      coalesce(sum(rs.pages_read), 0)::integer as total_pages_logged
    from public.reading_sessions rs
    where rs.owner_id = v_uid
    group by rs.book_id
  ),
  note_stats as (
    select
      bn.book_id,
      count(*)::integer as notes_count
    from public.book_notes bn
    where bn.owner_id = v_uid
    group by bn.book_id
  )
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.to_jsonb(b) || pg_catalog.jsonb_build_object(
        'sessions_count', coalesce(ss.sessions_count, 0),
        'total_minutes', coalesce(ss.total_minutes, 0),
        'total_pages_logged', coalesce(ss.total_pages_logged, 0),
        'pages_per_min', case
          when coalesce(ss.total_minutes, 0) > 0
            then pg_catalog.round(ss.total_pages_logged::numeric / ss.total_minutes::numeric, 2)
          else null
        end,
        'notes_count', coalesce(ns.notes_count, 0)
      ) order by b.status asc, b.position asc, b.created_at asc
    ),
    '[]'::jsonb
  )
  into v_books
  from public.books b
  left join session_stats ss on ss.book_id = b.id
  left join note_stats ns on ns.book_id = b.id
  where b.owner_id = v_uid
    and b.archived_at is null;

  -- Recent reading sessions (30)
  select coalesce(
    pg_catalog.jsonb_agg(row_json order by started_at desc),
    '[]'::jsonb
  )
  into v_recent_sessions
  from (
    select
      rs.started_at,
      pg_catalog.to_jsonb(rs) || pg_catalog.jsonb_build_object(
        'book_title', b.title,
        'book_author', b.author
      ) as row_json
    from public.reading_sessions rs
    join public.books b on b.id = rs.book_id and b.owner_id = v_uid
    where rs.owner_id = v_uid
    order by rs.local_date desc, rs.started_at desc
    limit 30
  ) sub;

  -- Recent book notes (100)
  select coalesce(
    pg_catalog.jsonb_agg(row_json order by created_at desc),
    '[]'::jsonb
  )
  into v_recent_notes
  from (
    select
      bn.created_at,
      pg_catalog.to_jsonb(bn) || pg_catalog.jsonb_build_object(
        'book_title', b.title
      ) as row_json
    from public.book_notes bn
    join public.books b on b.id = bn.book_id and b.owner_id = v_uid
    where bn.owner_id = v_uid
      and b.archived_at is null
    order by bn.created_at desc
    limit 100
  ) sub;

  -- Daily series (30 days)
  with days as (
    select (p_reference_date - 29 + i)::date as d
    from pg_catalog.generate_series(0, 29) as i
  ),
  r_agg as (
    select
      rs.local_date as d,
      coalesce(sum(rs.minutes), 0)::integer as reading_minutes,
      coalesce(sum(rs.pages_read), 0)::integer as pages_read
    from public.reading_sessions rs
    where rs.owner_id = v_uid
      and rs.local_date between (p_reference_date - 29) and p_reference_date
    group by rs.local_date
  ),
  m_agg as (
    select
      ms.local_date as d,
      coalesce(sum(ms.minutes), 0)::integer as meditation_minutes
    from public.meditation_sessions ms
    where ms.owner_id = v_uid
      and ms.local_date between (p_reference_date - 29) and p_reference_date
    group by ms.local_date
  )
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'local_date', days.d,
        'reading_minutes', coalesce(r_agg.reading_minutes, 0),
        'pages_read', coalesce(r_agg.pages_read, 0),
        'meditation_minutes', coalesce(m_agg.meditation_minutes, 0)
      ) order by days.d asc
    ),
    '[]'::jsonb
  )
  into v_daily_30d
  from days
  left join r_agg on r_agg.d = days.d
  left join m_agg on m_agg.d = days.d;

  -- Pace by book (top 12 by reading minutes)
  select coalesce(
    pg_catalog.jsonb_agg(row_json order by total_minutes desc),
    '[]'::jsonb
  )
  into v_pace_by_book
  from (
    select
      coalesce(sum(rs.minutes), 0)::integer as total_minutes,
      pg_catalog.jsonb_build_object(
        'book_id', b.id,
        'title', b.title,
        'total_minutes', coalesce(sum(rs.minutes), 0)::integer,
        'total_pages', coalesce(sum(rs.pages_read), 0)::integer,
        'pages_per_min', case
          when coalesce(sum(rs.minutes), 0) > 0
            then pg_catalog.round(sum(rs.pages_read)::numeric / sum(rs.minutes)::numeric, 2)
          else 0
        end
      ) as row_json
    from public.reading_sessions rs
    join public.books b on b.id = rs.book_id and b.owner_id = v_uid
    where rs.owner_id = v_uid
      and b.archived_at is null
    group by b.id, b.title
    order by total_minutes desc
    limit 12
  ) sub;

  -- Pace by week (last 12 weeks)
  with weeks as (
    select (v_week_start - ((11 - i) * 7))::date as wk
    from pg_catalog.generate_series(0, 11) as i
  ),
  r_wk as (
    select
      (rs.local_date - ((extract(isodow from rs.local_date)::integer - v_week_starts_on + 7) % 7))::date as wk,
      coalesce(sum(rs.minutes), 0)::integer as reading_minutes,
      coalesce(sum(rs.pages_read), 0)::integer as pages_read
    from public.reading_sessions rs
    where rs.owner_id = v_uid
      and rs.local_date between (v_week_start - 77) and (v_week_start + 6)
    group by 1
  ),
  m_wk as (
    select
      (ms.local_date - ((extract(isodow from ms.local_date)::integer - v_week_starts_on + 7) % 7))::date as wk,
      coalesce(sum(ms.minutes), 0)::integer as meditation_minutes
    from public.meditation_sessions ms
    where ms.owner_id = v_uid
      and ms.local_date between (v_week_start - 77) and (v_week_start + 6)
    group by 1
  )
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'week_start', weeks.wk,
        'reading_minutes', coalesce(r_wk.reading_minutes, 0),
        'pages_read', coalesce(r_wk.pages_read, 0),
        'pages_per_min', case
          when coalesce(r_wk.reading_minutes, 0) > 0
            then pg_catalog.round(r_wk.pages_read::numeric / r_wk.reading_minutes::numeric, 2)
          else 0
        end,
        'meditation_minutes', coalesce(m_wk.meditation_minutes, 0)
      ) order by weeks.wk asc
    ),
    '[]'::jsonb
  )
  into v_pace_by_week
  from weeks
  left join r_wk on r_wk.wk = weeks.wk
  left join m_wk on m_wk.wk = weeks.wk;

  -- Reading summary scalars
  select
    coalesce(sum(rs.minutes) filter (where rs.local_date = p_reference_date), 0)::integer,
    coalesce(sum(rs.pages_read) filter (where rs.local_date = p_reference_date), 0)::integer,
    coalesce(sum(rs.minutes) filter (where rs.local_date between (p_reference_date - 6) and p_reference_date), 0)::integer,
    coalesce(sum(rs.minutes) filter (where rs.local_date between (p_reference_date - 29) and p_reference_date), 0)::integer,
    coalesce(sum(rs.pages_read) filter (where rs.local_date between (p_reference_date - 29) and p_reference_date), 0)::integer,
    count(distinct rs.local_date) filter (where rs.local_date between (p_reference_date - 29) and p_reference_date)::integer,
    case
      when coalesce(sum(rs.minutes) filter (where rs.local_date between (p_reference_date - 29) and p_reference_date), 0) > 0
        then pg_catalog.round(
          coalesce(sum(rs.pages_read) filter (where rs.local_date between (p_reference_date - 29) and p_reference_date), 0)::numeric
          / sum(rs.minutes) filter (where rs.local_date between (p_reference_date - 29) and p_reference_date)::numeric,
          2
        )
      else null
    end
  into
    v_today_read_min,
    v_today_read_pages,
    v_min_7d,
    v_min_30d,
    v_pages_30d,
    v_days_read_30d,
    v_avg_ppm
  from public.reading_sessions rs
  where rs.owner_id = v_uid
    and rs.local_date <= p_reference_date;

  -- Reading current streak (consecutive days ending today or yesterday)
  v_streak_open := true;
  v_read_streak := 0;
  for v_check_d in
    select (p_reference_date - i)::date
    from pg_catalog.generate_series(0, 365) as i
  loop
    exit when not v_streak_open;
    select exists(
      select 1 from public.reading_sessions rs
      where rs.owner_id = v_uid and rs.local_date = v_check_d
    ) into v_has_activity;
    if v_has_activity then
      v_read_streak := v_read_streak + 1;
    elsif v_check_d = p_reference_date then
      null;
    else
      v_streak_open := false;
    end if;
  end loop;

  -- Reading best streak
  v_prev_d := null;
  v_run := 0;
  v_read_best_streak := 0;
  for v_d in
    select distinct rs.local_date
    from public.reading_sessions rs
    where rs.owner_id = v_uid and rs.local_date <= p_reference_date
    order by rs.local_date asc
  loop
    if v_prev_d is not null and (v_d - v_prev_d) = 1 then
      v_run := v_run + 1;
    else
      v_run := 1;
    end if;
    if v_run > v_read_best_streak then
      v_read_best_streak := v_run;
    end if;
    v_prev_d := v_d;
  end loop;

  v_reading_summary := pg_catalog.jsonb_build_object(
    'today_minutes', v_today_read_min,
    'today_pages', v_today_read_pages,
    'minutes_7d', v_min_7d,
    'minutes_30d', v_min_30d,
    'pages_30d', v_pages_30d,
    'avg_pages_per_min', v_avg_ppm,
    'current_streak', v_read_streak,
    'best_streak', v_read_best_streak,
    'days_read_30d', v_days_read_30d
  );

  -- Meditation summary
  select
    coalesce(sum(ms.minutes) filter (where ms.local_date = p_reference_date), 0)::integer,
    coalesce(sum(ms.minutes) filter (where ms.local_date between v_week_start and (v_week_start + 6)), 0)::integer,
    coalesce(sum(ms.minutes) filter (where ms.local_date between v_month_start and p_reference_date), 0)::integer,
    count(*)::integer
  into v_med_today_min, v_med_week_min, v_med_month_min, v_med_total_sessions
  from public.meditation_sessions ms
  where ms.owner_id = v_uid
    and ms.local_date <= p_reference_date;

  v_streak_open := true;
  v_med_streak := 0;
  for v_check_d in
    select (p_reference_date - i)::date
    from pg_catalog.generate_series(0, 365) as i
  loop
    exit when not v_streak_open;
    select exists(
      select 1 from public.meditation_sessions ms
      where ms.owner_id = v_uid and ms.local_date = v_check_d
    ) into v_has_activity;
    if v_has_activity then
      v_med_streak := v_med_streak + 1;
    elsif v_check_d = p_reference_date then
      null;
    else
      v_streak_open := false;
    end if;
  end loop;

  select coalesce(
    pg_catalog.jsonb_agg(row_json order by started_at desc),
    '[]'::jsonb
  )
  into v_med_recent
  from (
    select ms.started_at, pg_catalog.to_jsonb(ms) as row_json
    from public.meditation_sessions ms
    where ms.owner_id = v_uid
    order by ms.local_date desc, ms.started_at desc
    limit 30
  ) sub;

  v_meditation_summary := pg_catalog.jsonb_build_object(
    'today_minutes', v_med_today_min,
    'week_minutes', v_med_week_min,
    'month_minutes', v_med_month_min,
    'current_streak', v_med_streak,
    'total_sessions', v_med_total_sessions,
    'recent_sessions', v_med_recent
  );

  -- Journal summary
  select
    count(*)::integer,
    count(*) filter (where je.local_date between (p_reference_date - 29) and p_reference_date)::integer,
    max(je.local_date)
  into v_journal_total, v_journal_30d, v_journal_last_date
  from public.journal_entries je
  where je.owner_id = v_uid
    and je.archived_at is null;

  v_journal_summary := pg_catalog.jsonb_build_object(
    'total_entries', v_journal_total,
    'entries_30d', v_journal_30d,
    'last_entry_date', v_journal_last_date
  );

  return pg_catalog.jsonb_build_object(
    'reference_date', p_reference_date,
    'active_cycle', v_active_cycle,
    'linked_habits', pg_catalog.jsonb_build_object(
      'reading_habit_id', v_reading_habit_id,
      'meditation_habit_id', v_meditation_habit_id
    ),
    'available_build_habits', v_available_habits,
    'books', v_books,
    'recent_reading_sessions', v_recent_sessions,
    'recent_book_notes', v_recent_notes,
    'daily_series_30d', v_daily_30d,
    'pace_by_book', v_pace_by_book,
    'pace_by_week', v_pace_by_week,
    'reading_summary', v_reading_summary,
    'meditation_summary', v_meditation_summary,
    'journal_summary', v_journal_summary
  );
end;
$$;

revoke all on function public.mind_overview(date) from public;
grant execute on function public.mind_overview(date) to authenticated;

-- ---------------------------------------------------------------------------
-- 10. Update public.today_overview(p_local_date) — adds mind_today
-- Keeps 100% of existing F1 + F3 + F4 fields intact (single aggregated query for /hoy).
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
  v_mind_today jsonb;
  v_active_book jsonb := null;
  v_read_streak integer := 0;
  v_has_read boolean := false;
  v_check_d date;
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

  -- Mind summary for today + active book + reading streak
  select pg_catalog.jsonb_build_object(
    'id', b.id,
    'title', b.title,
    'author', b.author,
    'current_page', b.current_page,
    'total_pages', b.total_pages
  )
  into v_active_book
  from public.books b
  where b.owner_id = v_uid
    and b.archived_at is null
    and b.status = 'reading'
  order by b.reading_order asc nulls last, b.position asc, b.updated_at desc
  limit 1;

  v_streak_open := true;
  v_read_streak := 0;
  for v_check_d in
    select (p_local_date - i)::date
    from pg_catalog.generate_series(0, 365) as i
  loop
    exit when not v_streak_open;
    select exists(
      select 1 from public.reading_sessions rs
      where rs.owner_id = v_uid and rs.local_date = v_check_d
    ) into v_has_read;
    if v_has_read then
      v_read_streak := v_read_streak + 1;
    elsif v_check_d = p_local_date then
      null;
    else
      v_streak_open := false;
    end if;
  end loop;

  select pg_catalog.jsonb_build_object(
    'reading_minutes', coalesce((
      select sum(rs.minutes)::integer from public.reading_sessions rs
      where rs.owner_id = v_uid and rs.local_date = p_local_date
    ), 0),
    'pages_read', coalesce((
      select sum(rs.pages_read)::integer from public.reading_sessions rs
      where rs.owner_id = v_uid and rs.local_date = p_local_date
    ), 0),
    'reading_sessions_count', coalesce((
      select count(*)::integer from public.reading_sessions rs
      where rs.owner_id = v_uid and rs.local_date = p_local_date
    ), 0),
    'meditation_minutes', coalesce((
      select sum(ms.minutes)::integer from public.meditation_sessions ms
      where ms.owner_id = v_uid and ms.local_date = p_local_date
    ), 0),
    'meditation_sessions_count', coalesce((
      select count(*)::integer from public.meditation_sessions ms
      where ms.owner_id = v_uid and ms.local_date = p_local_date
    ), 0),
    'active_book', v_active_book,
    'reading_streak', v_read_streak
  )
  into v_mind_today;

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
    'money_today', v_money_today,
    'mind_today', v_mind_today
  );
end;
$$;

revoke all on function public.today_overview(date) from public;
grant execute on function public.today_overview(date) to authenticated;
