import { z } from 'zod';
import { isValidDayWindow } from '@/shared/lib/date';

const HHMM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;
const LOCAL_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const nullableUuid = z
  .string()
  .trim()
  .regex(UUID_REGEX, 'ID inválido')
  .nullable()
  .optional()
  .transform((val) => val ?? null);

export const scheduleBlockInputSchema = z
  .object({
    title: z.string().trim().min(1, 'El título es obligatorio').max(200, 'Máximo 200 caracteres'),
    category_id: nullableUuid,
    mode: z.enum(['recurring', 'single']),
    weekdays: z.array(z.number().int().min(1).max(7)).max(7),
    local_date: z.string().regex(LOCAL_DATE_REGEX, 'Fecha inválida').nullable().optional(),
    task_id: nullableUuid,
    start_time: z.string().regex(HHMM_REGEX, 'Usa formato HH:MM'),
    end_time: z.string().regex(HHMM_REGEX, 'Usa formato HH:MM'),
    crosses_midnight: z.boolean().default(false),
    is_key_block: z.boolean().default(false),
    notes: z.string().max(10000, 'Máximo 10 000 caracteres').default(''),
    location: z.string().max(200, 'Máximo 200 caracteres').default(''),
    remind_min_before: z.number().int().min(0).max(1440).nullable().optional(),
    is_flexible: z.boolean().default(true),
  })
  .superRefine((data, ctx) => {
    if (data.mode === 'recurring' && data.weekdays.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['weekdays'],
        message: 'Selecciona al menos un día para el bloque recurrente.',
      });
    }
    if (data.mode === 'single' && !data.local_date) {
      ctx.addIssue({
        code: 'custom',
        path: ['local_date'],
        message: 'Elige una fecha para el bloque puntual.',
      });
    }
    if (!data.crosses_midnight && !isValidDayWindow(data.start_time, data.end_time)) {
      ctx.addIssue({
        code: 'custom',
        path: ['end_time'],
        message: 'La hora de fin debe ser posterior a la de inicio (o marca cruza medianoche).',
      });
    }
  });

export type ScheduleBlockInput = z.infer<typeof scheduleBlockInputSchema>;

export const moveScheduleBlockSchema = z.object({
  block_id: z.string().regex(UUID_REGEX),
  scope: z.enum(['day', 'series']),
  local_date: z.string().regex(LOCAL_DATE_REGEX),
  new_weekday: z.number().int().min(1).max(7),
  new_start: z.string().regex(HHMM_REGEX),
  new_end: z.string().regex(HHMM_REGEX),
  new_date: z.string().regex(LOCAL_DATE_REGEX).nullable().optional(),
});

export const boardInputSchema = z.object({
  name: z.string().trim().min(1, 'El nombre es obligatorio').max(100, 'Máximo 100 caracteres'),
  category_id: nullableUuid,
});

export const taskInputSchema = z.object({
  board_id: z.string().regex(UUID_REGEX),
  column_id: z.string().regex(UUID_REGEX),
  cycle_goal_id: nullableUuid,
  category_id: nullableUuid,
  title: z.string().trim().min(1, 'El título es obligatorio').max(200, 'Máximo 200 caracteres'),
  notes_md: z.string().max(10000, 'Máximo 10 000 caracteres').default(''),
  priority: z.number().int().min(1).max(4).default(2),
  planned_date: z.string().regex(LOCAL_DATE_REGEX).nullable().optional(),
  estimate_min: z.number().int().min(1).max(1440).nullable().optional(),
});

export const checklistItemInputSchema = z.object({
  task_id: z.string().regex(UUID_REGEX),
  text: z.string().trim().min(1, 'Escribe el texto de la subtarea').max(200, 'Máximo 200 caracteres'),
});

export const habitInputSchema = z.object({
  name: z.string().trim().min(1, 'El nombre es obligatorio').max(140, 'Máximo 140 caracteres'),
  category_id: nullableUuid,
  polarity: z.enum(['build', 'avoid']),
  kind: z.enum(['check', 'count', 'duration']).default('check'),
  target_value: z.number().finite().gt(0, 'Debe ser mayor a 0').max(10000).default(1),
  unit: z.string().trim().max(32, 'Máximo 32 caracteres').default(''),
  weekdays: z.array(z.number().int().min(1).max(7)).min(1, 'Elige al menos un día').max(7),
  points_weight: z.number().int().min(1).max(5).default(3),
  start_date: z.string().regex(LOCAL_DATE_REGEX),
});

export type HabitInput = z.infer<typeof habitInputSchema>;

export const habitLogInputSchema = z.object({
  habit_id: z.string().regex(UUID_REGEX),
  local_date: z.string().regex(LOCAL_DATE_REGEX),
  status: z.enum(['done', 'skipped', 'relapsed']),
  value: z.number().finite().min(0).max(100000).nullable().optional(),
  note: z.string().max(1000).default(''),
});

export const cycleInputSchema = z
  .object({
    name: z.string().trim().min(1, 'El nombre es obligatorio').max(120, 'Máximo 120 caracteres'),
    starts_on: z.string().regex(LOCAL_DATE_REGEX),
    ends_on: z.string().regex(LOCAL_DATE_REGEX),
    status: z.enum(['active', 'completed', 'archived']).default('active'),
  })
  .refine((data) => data.ends_on >= data.starts_on, {
    path: ['ends_on'],
    message: 'La fecha de cierre debe ser igual o posterior al inicio.',
  });

export const cycleGoalInputSchema = z.object({
  cycle_id: z.string().regex(UUID_REGEX),
  title: z.string().trim().min(1, 'El objetivo es obligatorio').max(200, 'Máximo 200 caracteres'),
  category_id: nullableUuid,
  priority: z.number().int().min(1).max(3).default(1),
  progress_pct: z.number().int().min(0).max(100).default(0),
  notes: z.string().max(10000).default(''),
});

export const checkinInputSchema = z.object({
  local_date: z.string().regex(LOCAL_DATE_REGEX),
  score: z.number().int().min(0).max(100),
  score_breakdown: z.record(z.string(), z.unknown()),
  mood: z.number().int().min(1).max(5).nullable().optional(),
  energy: z.number().int().min(1).max(5).nullable().optional(),
  sleep_hours: z.number().finite().min(0).max(24).nullable().optional(),
  wins_note: z.string().max(4000).default(''),
  improve_note: z.string().max(4000).default(''),
});

export const importSelectionSchema = z.object({
  include_blocks: z.boolean(),
  include_build_habits: z.boolean(),
  include_avoid_habits: z.boolean(),
  include_cycle_goals: z.boolean(),
  include_reading_queue: z.boolean(),
  cycle_name: z.string().trim().min(1).max(120).default('Plan 60 Días'),
  cycle_starts_on: z.string().regex(LOCAL_DATE_REGEX),
});
