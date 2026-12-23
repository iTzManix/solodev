-- F2 Reminders (Web Push metadata) & Shopping Lists schema:
--   push_devices, reminders, shopping_lists, shopping_items
-- + RPC: ensure_default_shopping_lists
-- Security: RLS enabled on all tables, owner_id = (select auth.uid()), zero anon grants,
--   RPC is SECURITY INVOKER with search_path = ''.

-- ---------------------------------------------------------------------------
-- 1. public.push_devices
-- ---------------------------------------------------------------------------
create table public.push_devices (
  id            uuid primary key default gen_random_uuid(),
  owner_id      text not null default auth.uid() references auth."user"(id) on delete cascade,
  device_id     text not null check (char_length(device_id) between 8 and 128),
  label         text not null default 'Dispositivo' check (char_length(label) between 1 and 80),
  platform      text not null default 'android' check (platform in ('android', 'desktop', 'ios', 'other')),
  endpoint_hash text not null check (char_length(endpoint_hash) between 16 and 128),
  user_agent    text not null default '' check (char_length(user_agent) <= 300),
  enabled       boolean not null default true,
  last_seen_at  timestamptz not null default now(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint push_devices_owner_device_unique unique (owner_id, device_id)
);

create index push_devices_owner_idx on public.push_devices (owner_id, enabled);

alter table public.push_devices enable row level security;

create policy "push_devices_select_own" on public.push_devices
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "push_devices_insert_own" on public.push_devices
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "push_devices_update_own" on public.push_devices
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "push_devices_delete_own" on public.push_devices
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.push_devices to authenticated;

create trigger push_devices_touch_updated_at
  before update on public.push_devices
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 2. public.reminders
-- ---------------------------------------------------------------------------
create table public.reminders (
  id             uuid primary key default gen_random_uuid(),
  owner_id       text not null default auth.uid() references auth."user"(id) on delete cascade,
  title          text not null check (char_length(title) between 1 and 140),
  body           text not null default '' check (char_length(body) <= 500),
  remind_at      timestamptz,
  local_date     date,
  local_time     time,
  rrule          text not null default '' check (char_length(rrule) <= 200),
  source_type    text not null default 'manual' check (
    source_type in ('manual', 'schedule_block', 'habit', 'task', 'subscription', 'cooldown')
  ),
  source_id      uuid,
  status         text not null default 'scheduled' check (
    status in ('scheduled', 'paused', 'fired', 'cancelled')
  ),
  scheduler_name text not null unique check (scheduler_name ~ '^[a-zA-Z0-9._-]{4,64}$'),
  target_url     text not null default '/hoy' check (target_url ~ '^/[a-zA-Z0-9/_?=&-]*$'),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  archived_at    timestamptz
);

create index reminders_owner_status_idx on public.reminders (owner_id, status, archived_at);
create index reminders_owner_local_date_idx on public.reminders (owner_id, local_date);

alter table public.reminders enable row level security;

create policy "reminders_select_own" on public.reminders
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "reminders_insert_own" on public.reminders
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "reminders_update_own" on public.reminders
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "reminders_delete_own" on public.reminders
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.reminders to authenticated;

create trigger reminders_touch_updated_at
  before update on public.reminders
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 3. public.shopping_lists
-- ---------------------------------------------------------------------------
create table public.shopping_lists (
  id          uuid primary key default gen_random_uuid(),
  owner_id    text not null default auth.uid() references auth."user"(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 80),
  category_id uuid references public.life_categories(id) on delete set null,
  position    smallint not null default 0 check (position >= 0),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  archived_at timestamptz
);

create index shopping_lists_owner_pos_idx on public.shopping_lists (owner_id, position);
create index shopping_lists_category_idx on public.shopping_lists (category_id);

alter table public.shopping_lists enable row level security;

create policy "shopping_lists_select_own" on public.shopping_lists
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "shopping_lists_insert_own" on public.shopping_lists
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "shopping_lists_update_own" on public.shopping_lists
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "shopping_lists_delete_own" on public.shopping_lists
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.shopping_lists to authenticated;

create trigger shopping_lists_touch_updated_at
  before update on public.shopping_lists
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 4. public.shopping_items
-- ---------------------------------------------------------------------------
create table public.shopping_items (
  id            uuid primary key default gen_random_uuid(),
  owner_id      text not null default auth.uid() references auth."user"(id) on delete cascade,
  list_id       uuid not null references public.shopping_lists(id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 140),
  quantity      numeric(10, 2) not null default 1 check (quantity > 0 and quantity <= 99999),
  unit          text not null default '' check (char_length(unit) <= 32),
  est_price_bob numeric(12, 2) check (est_price_bob is null or est_price_bob >= 0),
  notes         text not null default '' check (char_length(notes) <= 300),
  checked_at    timestamptz,
  position      double precision not null default 0,
  recipe_id     uuid,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index shopping_items_owner_idx on public.shopping_items (owner_id);
create index shopping_items_list_pos_idx on public.shopping_items (list_id, position);

alter table public.shopping_items enable row level security;

create policy "shopping_items_select_own" on public.shopping_items
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "shopping_items_insert_own" on public.shopping_items
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "shopping_items_update_own" on public.shopping_items
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "shopping_items_delete_own" on public.shopping_items
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.shopping_items to authenticated;

create trigger shopping_items_touch_updated_at
  before update on public.shopping_items
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 5. RPC: public.ensure_default_shopping_lists()
-- ---------------------------------------------------------------------------
create or replace function public.ensure_default_shopping_lists()
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_owner text := auth.uid();
  v_count integer;
  v_lists jsonb;
begin
  if v_owner is null then
    raise exception 'UNAUTHORIZED' using errcode = '28000';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(v_owner || ':shopping_lists'));

  select count(*) into v_count
  from public.shopping_lists l
  where l.owner_id = v_owner
    and l.archived_at is null;

  if v_count = 0 then
    insert into public.shopping_lists (owner_id, name, position)
    values
      (v_owner, 'Supermercado', 0),
      (v_owner, 'Farmacia', 1),
      (v_owner, 'Casa', 2);
  end if;

  select coalesce(
    pg_catalog.jsonb_agg(pg_catalog.to_jsonb(l) order by l.position asc, l.created_at asc),
    '[]'::jsonb
  )
  into v_lists
  from public.shopping_lists l
  where l.owner_id = v_owner
    and l.archived_at is null;

  return v_lists;
end;
$$;

revoke all on function public.ensure_default_shopping_lists() from public;
grant execute on function public.ensure_default_shopping_lists() to authenticated;
