-- Fase 7.1: Preferencias de notificaciones proactivas (15 min, 5 min, ahora)
-- Compatible hacia atrás con today_overview(date) (que ya devuelve to_jsonb(v_profile)).
-- Security: RLS heredado de public.profiles (owner_id = (select auth.uid())), cero grants a anon.

alter table public.profiles
  add column if not exists notification_prefs jsonb not null
    default '{"enabled":true,"offsets_min":[15,5,0],"sleep_offsets_min":[15],"checkin_offsets_min":[15,0],"habit_offsets_min":[5,0],"sections":{"deep_work":true,"fitness":true,"nutrition":true,"study":true,"routine":true,"money":true,"leisure":true,"sleep":true}}'::jsonb;

alter table public.profiles
  drop constraint if exists profiles_notification_prefs_is_object;

alter table public.profiles
  add constraint profiles_notification_prefs_is_object
    check (pg_catalog.jsonb_typeof(notification_prefs) = 'object');
