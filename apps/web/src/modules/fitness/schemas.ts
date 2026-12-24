import { z } from 'zod';

export const MUSCLE_GROUPS = [
  'chest',
  'upper_back',
  'lats',
  'lower_back',
  'front_delts',
  'side_delts',
  'rear_delts',
  'biceps',
  'triceps',
  'forearms',
  'quads',
  'hamstrings',
  'glutes',
  'calves',
  'abs',
  'obliques',
  'full_body',
  'cardio',
  'other',
] as const;

export const WORKOUT_KINDS = [
  'strength_app',
  'dance',
  'mma',
  'calisthenics',
  'cardio',
  'walk',
  'other',
] as const;

export const WORKOUT_FEELINGS = ['terrible', 'bad', 'ok', 'good', 'great'] as const;
export const WORKOUT_SOURCES = ['screenshot_ai', 'text_parse', 'manual'] as const;
export const SET_TYPES = ['normal', 'failure', 'warmup', 'dropset'] as const;
export const FITNESS_GOAL_METRICS = [
  'sessions_per_week',
  'volume_per_week',
  'exercise_1rm',
  'minutes_per_week',
] as const;

const localDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (YYYY-MM-DD)');

export const danceDetailsSchema = z.object({
  style: z.string().trim().max(80).optional(),
  academy: z.string().trim().max(100).optional(),
  partner_work: z.boolean().optional(),
  focus: z.string().trim().max(200).optional(),
  moves_learned: z.array(z.string().trim().min(1).max(100)).max(25).optional(),
});

export const mmaDetailsSchema = z.object({
  discipline: z.string().trim().max(80).optional(),
  rounds: z.number().int().min(1).max(50).nullable().optional(),
  round_min: z.number().min(0.5).max(30).nullable().optional(),
  sparring: z.boolean().optional(),
  techniques: z.array(z.string().trim().min(1).max(100)).max(25).optional(),
});

export const cardioDetailsSchema = z.object({
  activity: z.string().trim().max(80).optional(),
  distance_km: z.number().min(0).max(500).nullable().optional(),
  elevation_m: z.number().min(0).max(15000).nullable().optional(),
  avg_hr: z.number().int().min(30).max(240).nullable().optional(),
  route: z.string().trim().max(140).optional(),
});

export const workoutSetDraftSchema = z.object({
  set_number: z.number().int().min(1).max(100),
  set_type: z.enum(SET_TYPES).default('normal'),
  weight_kg: z.number().min(0).max(2000).nullable().default(null),
  reps: z.number().int().min(0).max(1000).nullable().default(null),
  duration_s: z.number().int().min(0).max(86400).nullable().default(null),
  distance_m: z.number().min(0).max(500000).nullable().default(null),
  is_pr: z.boolean().default(false),
});

export const workoutExerciseDraftSchema = z.object({
  exercise_id: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(1, 'Nombre de ejercicio obligatorio').max(140),
  name_es: z.string().trim().max(140).optional(),
  muscle_primary: z.enum(MUSCLE_GROUPS).default('other'),
  equipment: z.string().trim().max(60).optional(),
  sets: z.array(workoutSetDraftSchema).max(60).default([]),
});

export const muscleLoadSchema = z.record(
  z.string().trim().min(1).max(40),
  z.number().min(0).max(100),
);

export const workoutSessionDraftSchema = z.object({
  id: z.string().uuid().optional(),
  kind: z.enum(WORKOUT_KINDS).default('strength_app'),
  title: z.string().trim().min(1, 'El título es obligatorio').max(200),
  local_date: localDateSchema,
  started_at: z.string().datetime().optional(),
  duration_s: z.number().int().min(0).max(86400).default(0),
  total_volume_kg: z.number().min(0).max(9_999_999).optional(),
  total_sets: z.number().int().min(0).max(1000).optional(),
  records_count: z.number().int().min(0).max(200).optional(),
  feeling: z.enum(WORKOUT_FEELINGS).nullable().default(null),
  effort_rpe: z.number().int().min(1).max(10).nullable().default(null),
  calories: z.number().int().min(0).max(20000).nullable().default(null),
  muscle_load: muscleLoadSchema.default({}),
  source: z.enum(WORKOUT_SOURCES).default('manual'),
  raw_summary: z.string().max(10000).optional(),
  parser_version: z.string().max(40).optional(),
  details: z.record(z.string(), z.unknown()).default({}),
  notes: z.string().max(10000).default(''),
  exercises: z.array(workoutExerciseDraftSchema).max(60).default([]),
});

export const parsedTileRawSchema = z.object({
  title: z.string().trim().max(200).nullable().optional(),
  local_date: localDateSchema.nullable().optional(),
  duration_s: z.number().min(0).max(86400).nullable().optional(),
  total_volume_kg: z.number().min(0).max(9_999_999).nullable().optional(),
  total_sets: z.number().int().min(0).max(1000).nullable().optional(),
  records_count: z.number().int().min(0).max(200).nullable().optional(),
  calories: z.number().int().min(0).max(20000).nullable().optional(),
  feeling: z.enum(WORKOUT_FEELINGS).nullable().optional(),
  muscle_load: z.record(z.string(), z.number().min(0).max(100)).nullable().optional().default({}),
  exercises: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(140),
        muscle_primary: z.string().trim().nullable().optional(),
        equipment: z.string().trim().max(60).nullable().optional(),
        sets: z
          .array(
            z.object({
              set_number: z.number().int().min(1).max(100).nullable().optional(),
              set_type: z.enum(SET_TYPES).nullable().optional().default('normal'),
              weight_kg: z.number().min(0).max(2000).nullable().optional().default(null),
              reps: z.number().int().min(0).max(1000).nullable().optional().default(null),
              duration_s: z.number().int().min(0).max(86400).nullable().optional().default(null),
              distance_m: z.number().min(0).max(500000).nullable().optional().default(null),
              is_pr: z.boolean().nullable().optional().default(false),
            }),
          )
          .max(60)
          .nullable()
          .optional()
          .default([]),
      }),
    )
    .max(40)
    .nullable()
    .optional()
    .default([]),
});

export const parseTextInputSchema = z.object({
  text: z.string().trim().min(5, 'Pega un resumen de entrenamiento válido').max(10000),
  local_date: localDateSchema.optional(),
});

export const fitnessGoalInputSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().max(140).default(''),
  metric: z.enum(FITNESS_GOAL_METRICS),
  exercise_id: z.string().uuid().nullable().optional(),
  target_value: z.number().positive('La meta debe ser mayor a 0').max(1_000_000),
  deadline: localDateSchema.nullable().optional(),
  is_active: z.boolean().default(true),
});

export const bodyMetricInputSchema = z
  .object({
    local_date: localDateSchema,
    weight_kg: z.number().gt(20, 'Peso fuera de rango').max(400).nullable().optional(),
    waist_cm: z.number().gt(30, 'Cintura fuera de rango').max(250).nullable().optional(),
    body_fat_pct: z.number().min(2, '% grasa fuera de rango').max(70).nullable().optional(),
    note: z.string().trim().max(1000).default(''),
  })
  .refine(
    (data) => data.weight_kg != null || data.waist_cm != null || data.body_fat_pct != null,
    { message: 'Ingresa al menos un valor (peso, cintura o % grasa).' },
  );
