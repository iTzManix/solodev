-- F6 Nutrition schema:
--   diet_plans, foods, food_servings, recipes, recipe_ingredients,
--   meal_plan_entries, meal_logs, food_swaps, water_logs
-- + view:
--   recipe_macros (security_invoker = true)
-- + FK link:
--   shopping_items.recipe_id -> recipes(id) on delete set null
-- + RPCs:
--   ensure_nutrition_bootstrap()
--   nutrition_overview(date)
--   daily_score_breakdown(date) [updated to feed lifestyle bucket from clean meals]
--   today_overview(date) [updated to add nutrition_today]
--
-- Security: RLS enabled on all tables, owner_id = (select auth.uid()), zero anon grants,
--   every FK column has its own non-partial covering index (leading FK column),
--   all RPCs are SECURITY INVOKER with search_path = ''.
-- NOTE: Never qualify extract(...) as pg_catalog.extract(...) in PostgreSQL.

-- ---------------------------------------------------------------------------
-- 1. public.diet_plans
-- ---------------------------------------------------------------------------
create table public.diet_plans (
  id              uuid primary key default gen_random_uuid(),
  owner_id        text not null default auth.uid() references auth."user"(id) on delete cascade,
  name            text not null check (pg_catalog.char_length(pg_catalog.btrim(name)) between 1 and 140),
  kcal_target     integer not null default 2200 check (kcal_target between 500 and 10000),
  protein_g       numeric(6, 1) not null default 150 check (protein_g between 0 and 1000),
  carbs_g         numeric(6, 1) not null default 230 check (carbs_g between 0 and 2000),
  fat_g           numeric(6, 1) not null default 70 check (fat_g between 0 and 500),
  fiber_g         numeric(6, 1) not null default 30 check (fiber_g between 0 and 200),
  water_ml_target integer not null default 3000 check (water_ml_target between 500 and 10000),
  active_from     date,
  active_until    date,
  is_active       boolean not null default true,
  rules           jsonb not null default '{"clean_meals_target":3,"rule_one_third":true,"avoid_pastries":true,"avoid_fast_food":true}'::jsonb,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  archived_at     timestamptz
);

create index diet_plans_owner_active_idx on public.diet_plans (owner_id, is_active, created_at desc);

alter table public.diet_plans enable row level security;

create policy "diet_plans_select_own" on public.diet_plans
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "diet_plans_insert_own" on public.diet_plans
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "diet_plans_update_own" on public.diet_plans
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "diet_plans_delete_own" on public.diet_plans
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.diet_plans to authenticated;

create trigger diet_plans_touch_updated_at
  before update on public.diet_plans
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 2. public.foods (canonical catalog for USDA, Open Food Facts, custom)
-- ---------------------------------------------------------------------------
create table public.foods (
  id              uuid primary key default gen_random_uuid(),
  owner_id        text not null default auth.uid() references auth."user"(id) on delete cascade,
  external_source text not null default 'custom' check (external_source in ('usda', 'openfoodfacts', 'fatsecret', 'custom')),
  external_id     text,
  barcode         text,
  name            text not null check (pg_catalog.char_length(pg_catalog.btrim(name)) between 1 and 200),
  name_es         text not null default '' check (pg_catalog.char_length(name_es) <= 200),
  brand           text not null default '' check (pg_catalog.char_length(brand) <= 140),
  category        text not null default '' check (pg_catalog.char_length(category) <= 100),
  kcal_100g       numeric(7, 2) not null default 0 check (kcal_100g between 0 and 1200),
  protein_100g    numeric(6, 2) not null default 0 check (protein_100g between 0 and 100),
  carbs_100g      numeric(6, 2) not null default 0 check (carbs_100g between 0 and 100),
  fat_100g        numeric(6, 2) not null default 0 check (fat_100g between 0 and 100),
  fiber_100g      numeric(6, 2) check (fiber_100g is null or fiber_100g between 0 and 100),
  sugar_100g      numeric(6, 2) check (sugar_100g is null or sugar_100g between 0 and 100),
  sodium_mg_100g  numeric(8, 2) check (sodium_mg_100g is null or sodium_mg_100g between 0 and 100000),
  nutriscore      char(1) check (nutriscore is null or nutriscore in ('a', 'b', 'c', 'd', 'e')),
  is_clean        boolean not null default true,
  tags            text[] not null default '{}',
  raw_meta        jsonb not null default '{}'::jsonb,
  cached_until    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  archived_at     timestamptz
);

create index foods_owner_name_idx on public.foods (owner_id, name);
create unique index foods_owner_external_unique
  on public.foods (owner_id, external_source, external_id)
  where external_source <> 'custom' and external_id is not null;
create index foods_owner_barcode_idx
  on public.foods (owner_id, barcode)
  where barcode is not null;

alter table public.foods enable row level security;

create policy "foods_select_own" on public.foods
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "foods_insert_own" on public.foods
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "foods_update_own" on public.foods
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "foods_delete_own" on public.foods
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.foods to authenticated;

create trigger foods_touch_updated_at
  before update on public.foods
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 3. public.food_servings
-- ---------------------------------------------------------------------------
create table public.food_servings (
  id                  uuid primary key default gen_random_uuid(),
  owner_id            text not null default auth.uid() references auth."user"(id) on delete cascade,
  food_id             uuid not null references public.foods(id) on delete cascade,
  external_serving_id text,
  label               text not null check (pg_catalog.char_length(pg_catalog.btrim(label)) between 1 and 120),
  grams               numeric(8, 2) not null check (grams > 0 and grams <= 10000),
  is_default          boolean not null default false,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index food_servings_owner_idx on public.food_servings (owner_id);
create index food_servings_food_idx on public.food_servings (food_id);

alter table public.food_servings enable row level security;

create policy "food_servings_select_own" on public.food_servings
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "food_servings_insert_own" on public.food_servings
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "food_servings_update_own" on public.food_servings
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "food_servings_delete_own" on public.food_servings
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.food_servings to authenticated;

create trigger food_servings_touch_updated_at
  before update on public.food_servings
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 4. public.recipes
-- ---------------------------------------------------------------------------
create table public.recipes (
  id              uuid primary key default gen_random_uuid(),
  owner_id        text not null default auth.uid() references auth."user"(id) on delete cascade,
  title           text not null check (pg_catalog.char_length(pg_catalog.btrim(title)) between 1 and 200),
  instructions_md text not null default '' check (pg_catalog.char_length(instructions_md) <= 10000),
  servings        numeric(4, 1) not null default 1 check (servings > 0 and servings <= 100),
  prep_min        smallint check (prep_min is null or prep_min between 0 and 1440),
  meal_slot       text not null default 'lunch' check (meal_slot in ('breakfast', 'lunch', 'dinner', 'snack')),
  is_clean        boolean not null default true,
  tags            text[] not null default '{}',
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  archived_at     timestamptz
);

create index recipes_owner_slot_idx on public.recipes (owner_id, meal_slot, created_at desc);

alter table public.recipes enable row level security;

create policy "recipes_select_own" on public.recipes
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "recipes_insert_own" on public.recipes
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "recipes_update_own" on public.recipes
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "recipes_delete_own" on public.recipes
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.recipes to authenticated;

create trigger recipes_touch_updated_at
  before update on public.recipes
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 5. public.recipe_ingredients
-- ---------------------------------------------------------------------------
create table public.recipe_ingredients (
  id         uuid primary key default gen_random_uuid(),
  owner_id   text not null default auth.uid() references auth."user"(id) on delete cascade,
  recipe_id  uuid not null references public.recipes(id) on delete cascade,
  food_id    uuid not null references public.foods(id) on delete cascade,
  serving_id uuid references public.food_servings(id) on delete set null,
  quantity   numeric(8, 2) not null default 1 check (quantity > 0 and quantity <= 1000),
  grams      numeric(8, 2) not null check (grams > 0 and grams <= 50000),
  note       text not null default '' check (pg_catalog.char_length(note) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index recipe_ingredients_owner_idx on public.recipe_ingredients (owner_id);
create index recipe_ingredients_recipe_idx on public.recipe_ingredients (recipe_id);
create index recipe_ingredients_food_idx on public.recipe_ingredients (food_id);
create index recipe_ingredients_serving_idx on public.recipe_ingredients (serving_id);

alter table public.recipe_ingredients enable row level security;

create policy "recipe_ingredients_select_own" on public.recipe_ingredients
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "recipe_ingredients_insert_own" on public.recipe_ingredients
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "recipe_ingredients_update_own" on public.recipe_ingredients
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "recipe_ingredients_delete_own" on public.recipe_ingredients
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.recipe_ingredients to authenticated;

create trigger recipe_ingredients_touch_updated_at
  before update on public.recipe_ingredients
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 6. View: public.recipe_macros (security_invoker = true)
-- ---------------------------------------------------------------------------
create or replace view public.recipe_macros
with (security_invoker = true)
as
select
  r.id as recipe_id,
  r.owner_id,
  r.title,
  r.servings,
  count(ri.id)::integer as ingredient_count,
  pg_catalog.round(coalesce(sum(f.kcal_100g * ri.grams / 100.0), 0), 1) as total_kcal,
  pg_catalog.round(coalesce(sum(f.protein_100g * ri.grams / 100.0), 0), 1) as total_protein_g,
  pg_catalog.round(coalesce(sum(f.carbs_100g * ri.grams / 100.0), 0), 1) as total_carbs_g,
  pg_catalog.round(coalesce(sum(f.fat_100g * ri.grams / 100.0), 0), 1) as total_fat_g,
  pg_catalog.round(coalesce(sum(coalesce(f.fiber_100g, 0) * ri.grams / 100.0), 0), 1) as total_fiber_g,
  pg_catalog.round(coalesce(sum(f.kcal_100g * ri.grams / 100.0), 0) / greatest(r.servings, 0.1), 1) as per_serving_kcal,
  pg_catalog.round(coalesce(sum(f.protein_100g * ri.grams / 100.0), 0) / greatest(r.servings, 0.1), 1) as per_serving_protein_g,
  pg_catalog.round(coalesce(sum(f.carbs_100g * ri.grams / 100.0), 0) / greatest(r.servings, 0.1), 1) as per_serving_carbs_g,
  pg_catalog.round(coalesce(sum(f.fat_100g * ri.grams / 100.0), 0) / greatest(r.servings, 0.1), 1) as per_serving_fat_g,
  pg_catalog.round(coalesce(sum(coalesce(f.fiber_100g, 0) * ri.grams / 100.0), 0) / greatest(r.servings, 0.1), 1) as per_serving_fiber_g
from public.recipes r
left join public.recipe_ingredients ri on ri.recipe_id = r.id and ri.owner_id = r.owner_id
left join public.foods f on f.id = ri.food_id and f.owner_id = r.owner_id
where r.archived_at is null
group by r.id, r.owner_id, r.title, r.servings;

revoke all on public.recipe_macros from public;
grant select on public.recipe_macros to authenticated;

-- ---------------------------------------------------------------------------
-- 7. public.meal_plan_entries
-- ---------------------------------------------------------------------------
create table public.meal_plan_entries (
  id         uuid primary key default gen_random_uuid(),
  owner_id   text not null default auth.uid() references auth."user"(id) on delete cascade,
  local_date date not null,
  slot       text not null check (slot in ('breakfast', 'lunch', 'dinner', 'snack')),
  recipe_id  uuid references public.recipes(id) on delete set null,
  food_id    uuid references public.foods(id) on delete set null,
  label      text not null default '' check (pg_catalog.char_length(label) <= 200),
  servings   numeric(6, 2) not null default 1 check (servings > 0 and servings <= 50),
  notes      text not null default '' check (pg_catalog.char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index meal_plan_entries_owner_date_idx on public.meal_plan_entries (owner_id, local_date, slot);
create index meal_plan_entries_recipe_idx on public.meal_plan_entries (recipe_id);
create index meal_plan_entries_food_idx on public.meal_plan_entries (food_id);

alter table public.meal_plan_entries enable row level security;

create policy "meal_plan_entries_select_own" on public.meal_plan_entries
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "meal_plan_entries_insert_own" on public.meal_plan_entries
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "meal_plan_entries_update_own" on public.meal_plan_entries
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "meal_plan_entries_delete_own" on public.meal_plan_entries
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.meal_plan_entries to authenticated;

create trigger meal_plan_entries_touch_updated_at
  before update on public.meal_plan_entries
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 8. public.meal_logs
-- ---------------------------------------------------------------------------
create table public.meal_logs (
  id                uuid primary key default gen_random_uuid(),
  owner_id          text not null default auth.uid() references auth."user"(id) on delete cascade,
  eaten_at          timestamptz not null default now(),
  local_date        date not null,
  slot              text not null check (slot in ('breakfast', 'lunch', 'dinner', 'snack')),
  entry_mode        text not null default 'quick_clean' check (entry_mode in ('quick_clean', 'detailed', 'photo_vision')),
  label             text not null check (pg_catalog.char_length(pg_catalog.btrim(label)) between 1 and 200),
  recipe_id         uuid references public.recipes(id) on delete set null,
  food_id           uuid references public.foods(id) on delete set null,
  serving_id        uuid references public.food_servings(id) on delete set null,
  quantity          numeric(8, 2) not null default 1 check (quantity > 0 and quantity <= 100),
  grams             numeric(8, 2) check (grams is null or (grams > 0 and grams <= 20000)),
  kcal              numeric(7, 1) check (kcal is null or (kcal >= 0 and kcal <= 20000)),
  protein_g         numeric(6, 1) check (protein_g is null or (protein_g >= 0 and protein_g <= 2000)),
  carbs_g           numeric(6, 1) check (carbs_g is null or (carbs_g >= 0 and carbs_g <= 2000)),
  fat_g             numeric(6, 1) check (fat_g is null or (fat_g >= 0 and fat_g <= 2000)),
  is_clean_meal     boolean not null default true,
  rule_one_third_ok boolean not null default true,
  ai_items          jsonb not null default '[]'::jsonb,
  notes             text not null default '' check (pg_catalog.char_length(notes) <= 1000),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index meal_logs_owner_date_idx on public.meal_logs (owner_id, local_date desc, eaten_at desc);
create index meal_logs_recipe_idx on public.meal_logs (recipe_id);
create index meal_logs_food_idx on public.meal_logs (food_id);
create index meal_logs_serving_idx on public.meal_logs (serving_id);

alter table public.meal_logs enable row level security;

create policy "meal_logs_select_own" on public.meal_logs
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "meal_logs_insert_own" on public.meal_logs
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "meal_logs_update_own" on public.meal_logs
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "meal_logs_delete_own" on public.meal_logs
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.meal_logs to authenticated;

create trigger meal_logs_touch_updated_at
  before update on public.meal_logs
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 9. public.food_swaps
-- ---------------------------------------------------------------------------
create table public.food_swaps (
  id                  uuid primary key default gen_random_uuid(),
  owner_id            text not null default auth.uid() references auth."user"(id) on delete cascade,
  food_id             uuid not null references public.foods(id) on delete cascade,
  alternative_food_id uuid not null references public.foods(id) on delete cascade,
  reason              text not null default '' check (pg_catalog.char_length(reason) <= 300),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint food_swaps_distinct check (food_id <> alternative_food_id),
  constraint food_swaps_unique unique (owner_id, food_id, alternative_food_id)
);

create index food_swaps_owner_idx on public.food_swaps (owner_id);
create index food_swaps_food_idx on public.food_swaps (food_id);
create index food_swaps_alt_food_idx on public.food_swaps (alternative_food_id);

alter table public.food_swaps enable row level security;

create policy "food_swaps_select_own" on public.food_swaps
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "food_swaps_insert_own" on public.food_swaps
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "food_swaps_update_own" on public.food_swaps
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "food_swaps_delete_own" on public.food_swaps
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.food_swaps to authenticated;

create trigger food_swaps_touch_updated_at
  before update on public.food_swaps
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 10. public.water_logs
-- ---------------------------------------------------------------------------
create table public.water_logs (
  id         uuid primary key default gen_random_uuid(),
  owner_id   text not null default auth.uid() references auth."user"(id) on delete cascade,
  local_date date not null,
  amount_ml  integer not null check (amount_ml between 50 and 5000),
  logged_at  timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index water_logs_owner_date_idx on public.water_logs (owner_id, local_date desc, logged_at desc);

alter table public.water_logs enable row level security;

create policy "water_logs_select_own" on public.water_logs
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "water_logs_insert_own" on public.water_logs
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "water_logs_update_own" on public.water_logs
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "water_logs_delete_own" on public.water_logs
  for delete to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.water_logs to authenticated;

create trigger water_logs_touch_updated_at
  before update on public.water_logs
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 11. Link public.shopping_items.recipe_id -> public.recipes(id)
-- ---------------------------------------------------------------------------
alter table public.shopping_items
  add constraint shopping_items_recipe_id_fkey
  foreign key (recipe_id) references public.recipes(id) on delete set null;

create index if not exists shopping_items_recipe_idx
  on public.shopping_items (recipe_id);

-- ---------------------------------------------------------------------------
-- 12. RPC: public.ensure_nutrition_bootstrap()
-- Idempotent seed of default diet plan, 10 everyday foods with servings, and 2 swaps.
-- ---------------------------------------------------------------------------
create or replace function public.ensure_nutrition_bootstrap()
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_owner text := auth.uid();
  v_plan_count integer;
  v_food_count integer;
  v_plan jsonb;
  v_pan_id uuid;
  v_avena_id uuid;
  v_mani_id uuid;
  v_huevo_id uuid;
  v_pollo_id uuid;
  v_arroz_id uuid;
  v_palta_id uuid;
  v_platano_id uuid;
  v_yogurt_id uuid;
  v_leche_id uuid;
begin
  if v_owner is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(v_owner || ':nutrition_bootstrap'));

  select count(*) into v_plan_count
  from public.diet_plans dp
  where dp.owner_id = v_owner and dp.archived_at is null and dp.is_active = true;

  if v_plan_count = 0 then
    insert into public.diet_plans (
      owner_id,
      name,
      kcal_target,
      protein_g,
      carbs_g,
      fat_g,
      fiber_g,
      water_ml_target,
      is_active,
      rules
    )
    values (
      v_owner,
      'Plan 60 Días · Comida Limpia',
      2200,
      150,
      230,
      70,
      30,
      3000,
      true,
      '{"clean_meals_target":3,"rule_one_third":true,"avoid_pastries":true,"avoid_fast_food":true}'::jsonb
    );
  end if;

  select count(*) into v_food_count
  from public.foods f
  where f.owner_id = v_owner and f.archived_at is null;

  if v_food_count = 0 then
    insert into public.foods (owner_id, external_source, name, name_es, category, kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g, is_clean)
    values (v_owner, 'custom', 'Egg, whole, cooked', 'Huevo entero', 'Proteína', 155, 12.6, 1.1, 10.6, 0, true)
    returning id into v_huevo_id;

    insert into public.foods (owner_id, external_source, name, name_es, category, kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g, is_clean)
    values (v_owner, 'custom', 'Chicken breast, cooked', 'Pechuga de pollo cocida', 'Proteína', 165, 31.0, 0, 3.6, 0, true)
    returning id into v_pollo_id;

    insert into public.foods (owner_id, external_source, name, name_es, category, kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g, is_clean)
    values (v_owner, 'custom', 'White rice, cooked', 'Arroz blanco cocido', 'Carbohidrato', 130, 2.7, 28.2, 0.3, 0.4, true)
    returning id into v_arroz_id;

    insert into public.foods (owner_id, external_source, name, name_es, category, kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g, is_clean)
    values (v_owner, 'custom', 'Oats, rolled, dry', 'Avena en hojuelas', 'Carbohidrato', 379, 13.2, 67.7, 6.5, 10.1, true)
    returning id into v_avena_id;

    insert into public.foods (owner_id, external_source, name, name_es, category, kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g, is_clean)
    values (v_owner, 'custom', 'Avocado', 'Palta / Aguacate', 'Grasa saludable', 160, 2.0, 8.5, 14.7, 6.7, true)
    returning id into v_palta_id;

    insert into public.foods (owner_id, external_source, name, name_es, category, kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g, is_clean)
    values (v_owner, 'custom', 'Peanuts, roasted unsalted', 'Maní natural tostado', 'Grasa saludable', 585, 23.7, 21.5, 49.7, 8.0, true)
    returning id into v_mani_id;

    insert into public.foods (owner_id, external_source, name, name_es, category, kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g, is_clean)
    values (v_owner, 'custom', 'Banana', 'Plátano', 'Fruta', 89, 1.1, 22.8, 0.3, 2.6, true)
    returning id into v_platano_id;

    insert into public.foods (owner_id, external_source, name, name_es, category, kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g, is_clean)
    values (v_owner, 'custom', 'Greek yogurt, plain', 'Yogurt griego natural', 'Lácteo', 97, 9.0, 3.9, 5.0, 0, true)
    returning id into v_yogurt_id;

    insert into public.foods (owner_id, external_source, name, name_es, category, kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g, is_clean)
    values (v_owner, 'custom', 'Milk, semi-skimmed', 'Leche semidescremada', 'Lácteo', 46, 3.3, 4.9, 1.6, 0, true)
    returning id into v_leche_id;

    insert into public.foods (owner_id, external_source, name, name_es, category, kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g, is_clean)
    values (v_owner, 'custom', 'White bread / pastries', 'Pan blanco / Masas', 'Evitar', 265, 9.0, 49.0, 3.2, 2.7, false)
    returning id into v_pan_id;

    insert into public.food_servings (owner_id, food_id, label, grams, is_default)
    values
      (v_owner, v_huevo_id, '1 huevo grande', 50, true),
      (v_owner, v_pollo_id, '1 porción (150 g)', 150, true),
      (v_owner, v_arroz_id, '1 taza cocida', 160, true),
      (v_owner, v_avena_id, '1/2 taza (45 g)', 45, true),
      (v_owner, v_palta_id, '1/2 palta', 75, true),
      (v_owner, v_mani_id, '1 puñado (30 g)', 30, true),
      (v_owner, v_platano_id, '1 unidad mediana', 118, true),
      (v_owner, v_yogurt_id, '1 vaso (170 g)', 170, true),
      (v_owner, v_leche_id, '1 taza (240 ml)', 240, true),
      (v_owner, v_pan_id, '1 unidad / marraqueta', 65, true);

    insert into public.food_swaps (owner_id, food_id, alternative_food_id, reason)
    values
      (v_owner, v_pan_id, v_avena_id, 'Más fibra y saciedad sostenida sin pico de glucosa.'),
      (v_owner, v_pan_id, v_mani_id, 'Grasas saludables y proteína como colación rápida.');
  end if;

  select pg_catalog.to_jsonb(dp)
  into v_plan
  from public.diet_plans dp
  where dp.owner_id = v_owner and dp.archived_at is null and dp.is_active = true
  order by dp.created_at desc
  limit 1;

  return pg_catalog.jsonb_build_object('diet_plan', v_plan);
end;
$$;

revoke all on function public.ensure_nutrition_bootstrap() from public;
grant execute on function public.ensure_nutrition_bootstrap() to authenticated;

-- ---------------------------------------------------------------------------
-- 13. RPC: public.nutrition_overview(p_reference_date date)
-- Aggregated query for /nutricion.
-- ---------------------------------------------------------------------------
create or replace function public.nutrition_overview(p_reference_date date)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid text := auth.uid();
  v_week_starts_on integer := 1;
  v_isodow integer;
  v_week_start date;
  v_week_end date;
  v_diet_plan jsonb := null;
  v_clean_target integer := 3;
  v_today_meals jsonb := '[]'::jsonb;
  v_today_totals jsonb;
  v_daily_14d jsonb := '[]'::jsonb;
  v_weekly_clean jsonb := '[]'::jsonb;
  v_foods jsonb := '[]'::jsonb;
  v_recipes jsonb := '[]'::jsonb;
  v_meal_plan_week jsonb := '[]'::jsonb;
  v_food_swaps jsonb := '[]'::jsonb;
  v_clean_streak integer := 0;
  v_clean_best integer := 0;
  v_streak_open boolean := true;
  v_check_d date;
  v_day_clean integer;
  v_d date;
  v_prev_d date := null;
  v_run integer := 0;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select case when p.week_starts_on in (1, 7) then p.week_starts_on else 1 end
  into v_week_starts_on
  from public.profiles p
  where p.owner_id = v_uid;

  if not found then
    v_week_starts_on := 1;
  end if;

  v_isodow := extract(isodow from p_reference_date)::integer;
  v_week_start := p_reference_date - ((v_isodow - v_week_starts_on + 7) % 7);
  v_week_end := v_week_start + 6;

  -- Active diet plan
  select pg_catalog.to_jsonb(dp)
  into v_diet_plan
  from public.diet_plans dp
  where dp.owner_id = v_uid and dp.archived_at is null and dp.is_active = true
  order by dp.created_at desc
  limit 1;

  if v_diet_plan is not null then
    v_clean_target := greatest(1, coalesce((v_diet_plan->'rules'->>'clean_meals_target')::integer, 3));
  end if;

  -- Today meals
  select coalesce(
    pg_catalog.jsonb_agg(pg_catalog.to_jsonb(ml) order by ml.eaten_at asc, ml.created_at asc),
    '[]'::jsonb
  )
  into v_today_meals
  from public.meal_logs ml
  where ml.owner_id = v_uid and ml.local_date = p_reference_date;

  -- Today totals
  select pg_catalog.jsonb_build_object(
    'kcal', pg_catalog.round(coalesce(sum(ml.kcal), 0), 1),
    'protein_g', pg_catalog.round(coalesce(sum(ml.protein_g), 0), 1),
    'carbs_g', pg_catalog.round(coalesce(sum(ml.carbs_g), 0), 1),
    'fat_g', pg_catalog.round(coalesce(sum(ml.fat_g), 0), 1),
    'clean_meals_count', count(*) filter (where ml.is_clean_meal = true)::integer,
    'total_meals_count', count(*)::integer,
    'rule_one_third_ok_count', count(*) filter (where ml.rule_one_third_ok = true)::integer,
    'water_ml', coalesce((
      select sum(wl.amount_ml)::integer
      from public.water_logs wl
      where wl.owner_id = v_uid and wl.local_date = p_reference_date
    ), 0)
  )
  into v_today_totals
  from public.meal_logs ml
  where ml.owner_id = v_uid and ml.local_date = p_reference_date;

  -- Clean meals streak (days where clean_meals_count >= v_clean_target)
  v_streak_open := true;
  v_clean_streak := 0;
  for v_check_d in
    select (p_reference_date - i)::date
    from pg_catalog.generate_series(0, 365) as i
  loop
    exit when not v_streak_open;
    select count(*)::integer into v_day_clean
    from public.meal_logs ml
    where ml.owner_id = v_uid and ml.local_date = v_check_d and ml.is_clean_meal = true;

    if v_day_clean >= v_clean_target then
      v_clean_streak := v_clean_streak + 1;
    elsif v_check_d = p_reference_date then
      null;
    else
      v_streak_open := false;
    end if;
  end loop;

  v_prev_d := null;
  v_run := 0;
  v_clean_best := 0;
  for v_d in
    select ml.local_date
    from public.meal_logs ml
    where ml.owner_id = v_uid and ml.is_clean_meal = true and ml.local_date <= p_reference_date
    group by ml.local_date
    having count(*) >= v_clean_target
    order by ml.local_date asc
  loop
    if v_prev_d is not null and (v_d - v_prev_d) = 1 then
      v_run := v_run + 1;
    else
      v_run := 1;
    end if;
    if v_run > v_clean_best then
      v_clean_best := v_run;
    end if;
    v_prev_d := v_d;
  end loop;

  -- Daily series (14 days)
  with days as (
    select (p_reference_date - 13 + i)::date as d
    from pg_catalog.generate_series(0, 13) as i
  ),
  m_agg as (
    select
      ml.local_date as d,
      pg_catalog.round(coalesce(sum(ml.kcal), 0), 1) as kcal,
      pg_catalog.round(coalesce(sum(ml.protein_g), 0), 1) as protein_g,
      count(*) filter (where ml.is_clean_meal = true)::integer as clean_meals
    from public.meal_logs ml
    where ml.owner_id = v_uid
      and ml.local_date between (p_reference_date - 13) and p_reference_date
    group by ml.local_date
  ),
  w_agg as (
    select
      wl.local_date as d,
      coalesce(sum(wl.amount_ml), 0)::integer as water_ml
    from public.water_logs wl
    where wl.owner_id = v_uid
      and wl.local_date between (p_reference_date - 13) and p_reference_date
    group by wl.local_date
  )
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'local_date', days.d,
        'kcal', coalesce(m_agg.kcal, 0),
        'protein_g', coalesce(m_agg.protein_g, 0),
        'clean_meals', coalesce(m_agg.clean_meals, 0),
        'water_ml', coalesce(w_agg.water_ml, 0)
      ) order by days.d asc
    ),
    '[]'::jsonb
  )
  into v_daily_14d
  from days
  left join m_agg on m_agg.d = days.d
  left join w_agg on w_agg.d = days.d;

  -- Weekly clean days (8 weeks)
  with weeks as (
    select (v_week_start - ((7 - i) * 7))::date as wk
    from pg_catalog.generate_series(0, 7) as i
  ),
  clean_days as (
    select
      (ml.local_date - ((extract(isodow from ml.local_date)::integer - v_week_starts_on + 7) % 7))::date as wk,
      ml.local_date as d
    from public.meal_logs ml
    where ml.owner_id = v_uid
      and ml.is_clean_meal = true
      and ml.local_date between (v_week_start - 49) and v_week_end
    group by 1, 2
    having count(*) >= v_clean_target
  ),
  wk_agg as (
    select wk, count(*)::integer as days_hit
    from clean_days
    group by wk
  )
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'week_start', weeks.wk,
        'clean_days', coalesce(wk_agg.days_hit, 0)
      ) order by weeks.wk asc
    ),
    '[]'::jsonb
  )
  into v_weekly_clean
  from weeks
  left join wk_agg on wk_agg.wk = weeks.wk;

  -- Foods catalog with servings (up to 250 active)
  select coalesce(
    pg_catalog.jsonb_agg(row_json order by sort_name asc),
    '[]'::jsonb
  )
  into v_foods
  from (
    select
      coalesce(nullif(f.name_es, ''), f.name) as sort_name,
      pg_catalog.to_jsonb(f) || pg_catalog.jsonb_build_object(
        'servings', coalesce((
          select pg_catalog.jsonb_agg(pg_catalog.to_jsonb(fs) order by fs.is_default desc, fs.label asc)
          from public.food_servings fs
          where fs.food_id = f.id and fs.owner_id = v_uid
        ), '[]'::jsonb)
      ) as row_json
    from public.foods f
    where f.owner_id = v_uid and f.archived_at is null
    order by sort_name asc
    limit 250
  ) sub;

  -- Recipes with macros (from security_invoker view) and ingredients
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.to_jsonb(r) || pg_catalog.jsonb_build_object(
        'macros', pg_catalog.to_jsonb(rm),
        'ingredients', coalesce((
          select pg_catalog.jsonb_agg(
            pg_catalog.to_jsonb(ri) || pg_catalog.jsonb_build_object(
              'food_name', coalesce(nullif(f.name_es, ''), f.name),
              'kcal_100g', f.kcal_100g,
              'protein_100g', f.protein_100g,
              'carbs_100g', f.carbs_100g,
              'fat_100g', f.fat_100g
            ) order by ri.created_at asc
          )
          from public.recipe_ingredients ri
          join public.foods f on f.id = ri.food_id and f.owner_id = v_uid
          where ri.recipe_id = r.id and ri.owner_id = v_uid
        ), '[]'::jsonb)
      ) order by r.created_at desc
    ),
    '[]'::jsonb
  )
  into v_recipes
  from public.recipes r
  left join public.recipe_macros rm on rm.recipe_id = r.id and rm.owner_id = v_uid
  where r.owner_id = v_uid and r.archived_at is null;

  -- Meal plan entries for the current week
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', mpe.id,
        'local_date', mpe.local_date,
        'slot', mpe.slot,
        'recipe_id', mpe.recipe_id,
        'food_id', mpe.food_id,
        'label', mpe.label,
        'servings', mpe.servings,
        'notes', mpe.notes,
        'display_title', coalesce(nullif(mpe.label, ''), r.title, nullif(f.name_es, ''), f.name, 'Comida'),
        'est_kcal', case
          when mpe.recipe_id is not null and rm.per_serving_kcal is not null
            then pg_catalog.round(rm.per_serving_kcal * mpe.servings, 0)
          when mpe.food_id is not null and f.kcal_100g is not null
            then pg_catalog.round(f.kcal_100g * mpe.servings, 0)
          else null
        end,
        'est_protein_g', case
          when mpe.recipe_id is not null and rm.per_serving_protein_g is not null
            then pg_catalog.round(rm.per_serving_protein_g * mpe.servings, 1)
          when mpe.food_id is not null and f.protein_100g is not null
            then pg_catalog.round(f.protein_100g * mpe.servings, 1)
          else null
        end
      ) order by mpe.local_date asc, mpe.slot asc, mpe.created_at asc
    ),
    '[]'::jsonb
  )
  into v_meal_plan_week
  from public.meal_plan_entries mpe
  left join public.recipes r on r.id = mpe.recipe_id and r.owner_id = v_uid
  left join public.recipe_macros rm on rm.recipe_id = r.id and rm.owner_id = v_uid
  left join public.foods f on f.id = mpe.food_id and f.owner_id = v_uid
  where mpe.owner_id = v_uid
    and mpe.local_date between v_week_start and v_week_end;

  -- Food swaps
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', sw.id,
        'food_id', sw.food_id,
        'alternative_food_id', sw.alternative_food_id,
        'reason', sw.reason,
        'food_name', coalesce(nullif(f1.name_es, ''), f1.name),
        'food_kcal_100g', f1.kcal_100g,
        'food_protein_100g', f1.protein_100g,
        'alt_name', coalesce(nullif(f2.name_es, ''), f2.name),
        'alt_kcal_100g', f2.kcal_100g,
        'alt_protein_100g', f2.protein_100g,
        'alt_is_clean', f2.is_clean
      ) order by sw.created_at desc
    ),
    '[]'::jsonb
  )
  into v_food_swaps
  from public.food_swaps sw
  join public.foods f1 on f1.id = sw.food_id and f1.owner_id = v_uid
  join public.foods f2 on f2.id = sw.alternative_food_id and f2.owner_id = v_uid
  where sw.owner_id = v_uid
    and f1.archived_at is null
    and f2.archived_at is null;

  return pg_catalog.jsonb_build_object(
    'reference_date', p_reference_date,
    'week_start', v_week_start,
    'week_end', v_week_end,
    'diet_plan', v_diet_plan,
    'today_meals', v_today_meals,
    'today_totals', v_today_totals,
    'daily_series_14d', v_daily_14d,
    'weekly_clean_days', v_weekly_clean,
    'clean_streak', pg_catalog.jsonb_build_object(
      'current_streak', v_clean_streak,
      'best_streak', v_clean_best
    ),
    'foods', v_foods,
    'recipes', v_recipes,
    'meal_plan_week', v_meal_plan_week,
    'food_swaps', v_food_swaps
  );
end;
$$;

revoke all on function public.nutrition_overview(date) from public;
grant execute on function public.nutrition_overview(date) to authenticated;

-- ---------------------------------------------------------------------------
-- 14. Update public.daily_score_breakdown(p_local_date) — feeds lifestyle bucket
-- from clean meals target when an active diet plan existed or meals were logged.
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
  v_clean_target integer := 3;
  v_has_plan boolean := false;
  v_meals_today integer := 0;
  v_clean_today integer := 0;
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

  v_isodow := extract(isodow from p_local_date)::smallint;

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

  -- Lifestyle bucket: clean meals vs diet plan target
  select
    true,
    greatest(1, coalesce((dp.rules->>'clean_meals_target')::integer, 3))
  into v_has_plan, v_clean_target
  from public.diet_plans dp
  where dp.owner_id = v_uid
    and dp.archived_at is null
    and dp.is_active = true
    and dp.created_at::date <= p_local_date
  order by dp.created_at desc
  limit 1;

  select
    count(*)::integer,
    count(*) filter (where ml.is_clean_meal = true)::integer
  into v_meals_today, v_clean_today
  from public.meal_logs ml
  where ml.owner_id = v_uid and ml.local_date = p_local_date;

  if coalesce(v_has_plan, false) or v_meals_today > 0 then
    v_lifestyle_total := v_clean_target;
    v_lifestyle_done := least(v_clean_today, v_clean_target);
  end if;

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
        'effective_weight', case when v_lifestyle_total > 0 and v_active_weight > 0 then pg_catalog.round((v_w_lifestyle / v_active_weight) * 100, 1) else 0 end,
        'earned', v_lifestyle_done,
        'possible', v_lifestyle_total,
        'points', case when v_lifestyle_total > 0 and v_active_weight > 0 then pg_catalog.round(((v_lifestyle_done / v_lifestyle_total) * v_w_lifestyle / v_active_weight) * 100, 1) else 0 end
      )
    )
  );
end;
$$;

revoke all on function public.daily_score_breakdown(date) from public;
grant execute on function public.daily_score_breakdown(date) to authenticated;

-- ---------------------------------------------------------------------------
-- 15. Update public.today_overview(p_local_date) — adds nutrition_today
-- Keeps 100% of existing F1 + F3 + F4 + F5 fields intact.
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
  v_nutrition_today jsonb;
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
  v_kcal_target integer := 2200;
  v_protein_target numeric(6, 1) := 150;
  v_water_target integer := 3000;
  v_clean_target integer := 3;
  v_clean_streak integer := 0;
  v_day_clean integer := 0;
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

  -- Nutrition summary for today + clean streak
  select
    dp.kcal_target,
    dp.protein_g,
    dp.water_ml_target,
    greatest(1, coalesce((dp.rules->>'clean_meals_target')::integer, 3))
  into v_kcal_target, v_protein_target, v_water_target, v_clean_target
  from public.diet_plans dp
  where dp.owner_id = v_uid and dp.archived_at is null and dp.is_active = true
  order by dp.created_at desc
  limit 1;

  if not found then
    v_kcal_target := 2200;
    v_protein_target := 150;
    v_water_target := 3000;
    v_clean_target := 3;
  end if;

  v_streak_open := true;
  v_clean_streak := 0;
  for v_check_d in
    select (p_local_date - i)::date
    from pg_catalog.generate_series(0, 365) as i
  loop
    exit when not v_streak_open;
    select count(*)::integer into v_day_clean
    from public.meal_logs ml
    where ml.owner_id = v_uid and ml.local_date = v_check_d and ml.is_clean_meal = true;

    if v_day_clean >= v_clean_target then
      v_clean_streak := v_clean_streak + 1;
    elsif v_check_d = p_local_date then
      null;
    else
      v_streak_open := false;
    end if;
  end loop;

  select pg_catalog.jsonb_build_object(
    'kcal', pg_catalog.round(coalesce(sum(ml.kcal), 0), 1),
    'protein_g', pg_catalog.round(coalesce(sum(ml.protein_g), 0), 1),
    'carbs_g', pg_catalog.round(coalesce(sum(ml.carbs_g), 0), 1),
    'fat_g', pg_catalog.round(coalesce(sum(ml.fat_g), 0), 1),
    'kcal_target', v_kcal_target,
    'protein_target', v_protein_target,
    'clean_meals_count', count(*) filter (where ml.is_clean_meal = true)::integer,
    'clean_meals_target', v_clean_target,
    'total_meals_count', count(*)::integer,
    'water_ml', coalesce((
      select sum(wl.amount_ml)::integer from public.water_logs wl
      where wl.owner_id = v_uid and wl.local_date = p_local_date
    ), 0),
    'water_ml_target', v_water_target,
    'clean_streak', v_clean_streak
  )
  into v_nutrition_today
  from public.meal_logs ml
  where ml.owner_id = v_uid and ml.local_date = p_local_date;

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
    'mind_today', v_mind_today,
    'nutrition_today', v_nutrition_today
  );
end;
$$;

revoke all on function public.today_overview(date) from public;
grant execute on function public.today_overview(date) to authenticated;
