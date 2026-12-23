-- Add covering index on workout_sets(exercise_id) to satisfy foreign key
-- workout_sets_exercise_id_fkey and eliminate db lint unindexed_foreign_keys warning.
create index if not exists workout_sets_exercise_id_idx
  on public.workout_sets (exercise_id);
