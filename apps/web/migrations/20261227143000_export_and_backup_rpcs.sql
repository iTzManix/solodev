-- F7.3 Export & Weekly S3 Backup RPCs:
--   public.export_user_data()          [authenticated, SECURITY INVOKER]
--   public.backup_export_all_users()   [service_role ONLY, SECURITY INVOKER]
--
-- Security:
--   - Zero anon grants.
--   - backup_export_all_users is revoked from public, anon, and authenticated; granted ONLY to service_role.
--   - search_path = '' on both functions; all tables schema-qualified.
-- NOTE: Never qualify coalesce(...), greatest(...), least(...), or extract(...) with pg_catalog.

-- ---------------------------------------------------------------------------
-- 1. public.export_user_data()
-- Returns the complete portable JSON export for the signed-in user only.
-- ---------------------------------------------------------------------------
create or replace function public.export_user_data()
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_uid text := auth.uid();
  v_tables jsonb;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  select pg_catalog.jsonb_build_object(
    'profiles', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.profiles t where t.owner_id = v_uid),
    'life_categories', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.position asc), '[]'::jsonb) from public.life_categories t where t.owner_id = v_uid),
    'cycles', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.starts_on desc), '[]'::jsonb) from public.cycles t where t.owner_id = v_uid),
    'cycle_goals', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.priority asc), '[]'::jsonb) from public.cycle_goals t where t.owner_id = v_uid),
    'boards', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.position asc), '[]'::jsonb) from public.boards t where t.owner_id = v_uid),
    'board_columns', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.position asc), '[]'::jsonb) from public.board_columns t where t.owner_id = v_uid),
    'tasks', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.created_at desc), '[]'::jsonb) from public.tasks t where t.owner_id = v_uid),
    'checklist_items', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.position asc), '[]'::jsonb) from public.checklist_items t where t.owner_id = v_uid),
    'schedule_blocks', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.start_time asc), '[]'::jsonb) from public.schedule_blocks t where t.owner_id = v_uid),
    'schedule_exceptions', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.local_date desc), '[]'::jsonb) from public.schedule_exceptions t where t.owner_id = v_uid),
    'habits', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.position asc), '[]'::jsonb) from public.habits t where t.owner_id = v_uid),
    'habit_logs', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.local_date desc), '[]'::jsonb) from public.habit_logs t where t.owner_id = v_uid),
    'daily_checkins', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.local_date desc), '[]'::jsonb) from public.daily_checkins t where t.owner_id = v_uid),
    'reminders', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.created_at desc), '[]'::jsonb) from public.reminders t where t.owner_id = v_uid),
    'shopping_lists', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.position asc), '[]'::jsonb) from public.shopping_lists t where t.owner_id = v_uid),
    'shopping_items', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.position asc), '[]'::jsonb) from public.shopping_items t where t.owner_id = v_uid),
    'exercises', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.name asc), '[]'::jsonb) from public.exercises t where t.owner_id = v_uid),
    'workout_sessions', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.local_date desc), '[]'::jsonb) from public.workout_sessions t where t.owner_id = v_uid),
    'workout_sets', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.exercise_order asc, t.set_number asc), '[]'::jsonb) from public.workout_sets t where t.owner_id = v_uid),
    'fitness_goals', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.created_at desc), '[]'::jsonb) from public.fitness_goals t where t.owner_id = v_uid),
    'body_metrics', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.local_date desc), '[]'::jsonb) from public.body_metrics t where t.owner_id = v_uid),
    'accounts', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.position asc), '[]'::jsonb) from public.accounts t where t.owner_id = v_uid),
    'money_categories', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.position asc), '[]'::jsonb) from public.money_categories t where t.owner_id = v_uid),
    'ventures', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.created_at desc), '[]'::jsonb) from public.ventures t where t.owner_id = v_uid),
    'subscriptions', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.next_charge_on asc), '[]'::jsonb) from public.subscriptions t where t.owner_id = v_uid),
    'transactions', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.local_date desc, t.occurred_at desc), '[]'::jsonb) from public.transactions t where t.owner_id = v_uid),
    'budgets', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.created_at desc), '[]'::jsonb) from public.budgets t where t.owner_id = v_uid),
    'purchase_cooldowns', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.created_at desc), '[]'::jsonb) from public.purchase_cooldowns t where t.owner_id = v_uid),
    'books', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.position asc), '[]'::jsonb) from public.books t where t.owner_id = v_uid),
    'reading_sessions', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.local_date desc), '[]'::jsonb) from public.reading_sessions t where t.owner_id = v_uid),
    'book_notes', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.created_at desc), '[]'::jsonb) from public.book_notes t where t.owner_id = v_uid),
    'journal_entries', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.local_date desc, t.created_at desc), '[]'::jsonb) from public.journal_entries t where t.owner_id = v_uid),
    'meditation_sessions', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.local_date desc), '[]'::jsonb) from public.meditation_sessions t where t.owner_id = v_uid),
    'diet_plans', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.created_at desc), '[]'::jsonb) from public.diet_plans t where t.owner_id = v_uid),
    'foods', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.name asc), '[]'::jsonb) from public.foods t where t.owner_id = v_uid),
    'food_servings', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.created_at asc), '[]'::jsonb) from public.food_servings t where t.owner_id = v_uid),
    'recipes', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.title asc), '[]'::jsonb) from public.recipes t where t.owner_id = v_uid),
    'recipe_ingredients', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.created_at asc), '[]'::jsonb) from public.recipe_ingredients t where t.owner_id = v_uid),
    'meal_plan_entries', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.local_date desc), '[]'::jsonb) from public.meal_plan_entries t where t.owner_id = v_uid),
    'meal_logs', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.local_date desc, t.eaten_at desc), '[]'::jsonb) from public.meal_logs t where t.owner_id = v_uid),
    'food_swaps', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.created_at desc), '[]'::jsonb) from public.food_swaps t where t.owner_id = v_uid),
    'water_logs', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) order by t.local_date desc), '[]'::jsonb) from public.water_logs t where t.owner_id = v_uid)
  )
  into v_tables;

  return pg_catalog.jsonb_build_object(
    'schema_version', 'solodev-export-v1',
    'exported_at', now(),
    'owner_id', v_uid,
    'tables', v_tables
  );
end;
$$;

revoke all on function public.export_user_data() from public;
grant execute on function public.export_user_data() to authenticated;

-- ---------------------------------------------------------------------------
-- 2. public.backup_export_all_users()
-- Exclusive to service_role (called by Go weekly-backup Lambda with SigV4).
-- ---------------------------------------------------------------------------
create or replace function public.backup_export_all_users()
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_users jsonb := '[]'::jsonb;
begin
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'owner_id', p.owner_id,
        'display_name', p.display_name,
        'tables', pg_catalog.jsonb_build_object(
          'profiles', pg_catalog.jsonb_build_array(pg_catalog.to_jsonb(p)),
          'life_categories', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.life_categories t where t.owner_id = p.owner_id),
          'cycles', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.cycles t where t.owner_id = p.owner_id),
          'cycle_goals', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.cycle_goals t where t.owner_id = p.owner_id),
          'boards', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.boards t where t.owner_id = p.owner_id),
          'board_columns', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.board_columns t where t.owner_id = p.owner_id),
          'tasks', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.tasks t where t.owner_id = p.owner_id),
          'checklist_items', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.checklist_items t where t.owner_id = p.owner_id),
          'schedule_blocks', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.schedule_blocks t where t.owner_id = p.owner_id),
          'schedule_exceptions', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.schedule_exceptions t where t.owner_id = p.owner_id),
          'habits', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.habits t where t.owner_id = p.owner_id),
          'habit_logs', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.habit_logs t where t.owner_id = p.owner_id),
          'daily_checkins', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.daily_checkins t where t.owner_id = p.owner_id),
          'reminders', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.reminders t where t.owner_id = p.owner_id),
          'shopping_lists', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.shopping_lists t where t.owner_id = p.owner_id),
          'shopping_items', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.shopping_items t where t.owner_id = p.owner_id),
          'exercises', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.exercises t where t.owner_id = p.owner_id),
          'workout_sessions', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.workout_sessions t where t.owner_id = p.owner_id),
          'workout_sets', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.workout_sets t where t.owner_id = p.owner_id),
          'fitness_goals', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.fitness_goals t where t.owner_id = p.owner_id),
          'body_metrics', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.body_metrics t where t.owner_id = p.owner_id),
          'accounts', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.accounts t where t.owner_id = p.owner_id),
          'money_categories', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.money_categories t where t.owner_id = p.owner_id),
          'ventures', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.ventures t where t.owner_id = p.owner_id),
          'subscriptions', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.subscriptions t where t.owner_id = p.owner_id),
          'transactions', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.transactions t where t.owner_id = p.owner_id),
          'budgets', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.budgets t where t.owner_id = p.owner_id),
          'purchase_cooldowns', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.purchase_cooldowns t where t.owner_id = p.owner_id),
          'books', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.books t where t.owner_id = p.owner_id),
          'reading_sessions', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.reading_sessions t where t.owner_id = p.owner_id),
          'book_notes', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.book_notes t where t.owner_id = p.owner_id),
          'journal_entries', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.journal_entries t where t.owner_id = p.owner_id),
          'meditation_sessions', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.meditation_sessions t where t.owner_id = p.owner_id),
          'diet_plans', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.diet_plans t where t.owner_id = p.owner_id),
          'foods', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.foods t where t.owner_id = p.owner_id),
          'food_servings', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.food_servings t where t.owner_id = p.owner_id),
          'recipes', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.recipes t where t.owner_id = p.owner_id),
          'recipe_ingredients', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.recipe_ingredients t where t.owner_id = p.owner_id),
          'meal_plan_entries', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.meal_plan_entries t where t.owner_id = p.owner_id),
          'meal_logs', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.meal_logs t where t.owner_id = p.owner_id),
          'food_swaps', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.food_swaps t where t.owner_id = p.owner_id),
          'water_logs', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) from public.water_logs t where t.owner_id = p.owner_id)
        )
      )
    ),
    '[]'::jsonb
  )
  into v_users
  from public.profiles p;

  return pg_catalog.jsonb_build_object(
    'schema_version', 'solodev-backup-v1',
    'exported_at', now(),
    'users', v_users
  );
end;
$$;

revoke all on function public.backup_export_all_users() from public;
revoke all on function public.backup_export_all_users() from anon;
revoke all on function public.backup_export_all_users() from authenticated;
grant execute on function public.backup_export_all_users() to service_role;
