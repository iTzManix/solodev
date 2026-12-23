-- F0 Core schema: private helpers, profiles, life_categories, RLS and idempotent bootstrap
-- Region: us-east-2 | Timezone default: America/La_Paz | Currency default: BOB

create schema if not exists private;

create or replace function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

revoke all on function private.touch_updated_at() from public;

-- ---------------------------------------------------------------------------
-- public.profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  owner_id            text primary key default auth.uid() references auth."user"(id) on delete cascade,
  display_name        text not null default '' check (char_length(display_name) <= 120),
  timezone            text not null default 'America/La_Paz' check (char_length(timezone) between 1 and 64),
  locale              text not null default 'es-BO' check (char_length(locale) between 2 and 16),
  currency            char(3) not null default 'BOB' check (currency in ('BOB', 'USD')),
  default_usd_bob_rate numeric(10,4) not null default 6.9600 check (default_usd_bob_rate > 0),
  week_starts_on      smallint not null default 1 check (week_starts_on between 1 and 7),
  day_start_time      time not null default '05:00',
  day_end_time        time not null default '23:30',
  theme               text not null default 'dark' check (theme in ('dark', 'light', 'system')),
  checkin_time        time not null default '20:45',
  score_weights       jsonb not null default '{"build":40,"avoid":25,"blocks":25,"lifestyle":10}'::jsonb,
  ai_enabled          boolean not null default true,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint profiles_day_window_valid check (day_end_time > day_start_time),
  constraint profiles_score_weights_object check (jsonb_typeof(score_weights) = 'object')
);

alter table public.profiles enable row level security;

create policy "profiles_select_own" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = owner_id);

create policy "profiles_insert_own" on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = owner_id);

create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy "profiles_delete_own" on public.profiles
  for delete to authenticated
  using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.profiles to authenticated;

create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row
  execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- public.life_categories
-- ---------------------------------------------------------------------------
create table public.life_categories (
  id          uuid primary key default gen_random_uuid(),
  owner_id    text not null default auth.uid() references auth."user"(id) on delete cascade,
  slug        text not null check (slug ~ '^[a-z0-9_]{1,40}$'),
  name        text not null check (char_length(name) between 1 and 80),
  icon        text not null check (char_length(icon) between 1 and 40),
  color_token text not null check (color_token in ('indigo', 'cyan', 'emerald', 'green', 'amber', 'blue', 'violet', 'rose', 'zinc')),
  position    smallint not null default 0 check (position >= 0),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  archived_at timestamptz,
  constraint life_categories_owner_slug_unique unique (owner_id, slug)
);

create index life_categories_owner_pos_idx on public.life_categories (owner_id, position);

alter table public.life_categories enable row level security;

create policy "life_categories_select_own" on public.life_categories
  for select to authenticated
  using ((select auth.uid()) = owner_id);

create policy "life_categories_insert_own" on public.life_categories
  for insert to authenticated
  with check ((select auth.uid()) = owner_id);

create policy "life_categories_update_own" on public.life_categories
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy "life_categories_delete_own" on public.life_categories
  for delete to authenticated
  using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.life_categories to authenticated;

create trigger life_categories_touch_updated_at
  before update on public.life_categories
  for each row
  execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- public.ensure_core_bootstrap(p_display_name)
-- Runs as SECURITY INVOKER so RLS enforces per-user ownership on every write.
-- ---------------------------------------------------------------------------
create or replace function public.ensure_core_bootstrap(p_display_name text default '')
returns public.profiles
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid text;
  v_profile public.profiles;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  insert into public.profiles (owner_id, display_name)
  values (v_uid, pg_catalog.left(pg_catalog.btrim(coalesce(p_display_name, '')), 120))
  on conflict (owner_id) do nothing;

  insert into public.life_categories (owner_id, slug, name, icon, color_token, position)
  values
    (v_uid, 'sleep',     'Sueño',                        'Moon',     'indigo',  1),
    (v_uid, 'routine',   'Rutina / Higiene',             'Sun',      'cyan',    2),
    (v_uid, 'fitness',   'Ejercicio / Gym / Baile',      'Dumbbell', 'emerald', 3),
    (v_uid, 'nutrition', 'Alimentación',                 'Utensils', 'amber',   4),
    (v_uid, 'deep_work', 'Deep Work / Startup / Empleo', 'Terminal', 'blue',    5),
    (v_uid, 'study',     'Estudio / Inglés / Lectura',   'BookOpen', 'violet',  6),
    (v_uid, 'leisure',   'Ocio / Social / Hogar',        'Heart',    'rose',    7),
    (v_uid, 'money',     'Finanzas / Negocios',          'Wallet',   'green',   8)
  on conflict (owner_id, slug) do nothing;

  select * into v_profile
  from public.profiles
  where owner_id = v_uid;

  return v_profile;
end;
$$;

revoke all on function public.ensure_core_bootstrap(text) from public;
grant execute on function public.ensure_core_bootstrap(text) to authenticated;
