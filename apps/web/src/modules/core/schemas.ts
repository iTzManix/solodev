import { z } from 'zod';
import { isValidDayWindow } from '@/shared/lib/date';

const HHMM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/;

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email('Ingresa un correo electrónico válido')),
  password: z.string().min(1, 'Ingresa tu contraseña').max(128, 'Contraseña demasiado larga'),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const scoreWeightsSchema = z
  .object({
    build: z.number().int().min(0).max(100),
    avoid: z.number().int().min(0).max(100),
    blocks: z.number().int().min(0).max(100),
    lifestyle: z.number().int().min(0).max(100),
  })
  .refine((w) => w.build + w.avoid + w.blocks + w.lifestyle === 100, {
    message: 'Los pesos del punteo diario deben sumar exactamente 100.',
  });

export const notificationPrefsSchema = z.object({
  enabled: z.boolean(),
  offsets_min: z.array(z.number().int().min(0).max(120)).max(6),
  sleep_offsets_min: z.array(z.number().int().min(0).max(120)).max(4),
  checkin_offsets_min: z.array(z.number().int().min(0).max(120)).max(4),
  habit_offsets_min: z.array(z.number().int().min(0).max(120)).max(4),
  sections: z.object({
    deep_work: z.boolean(),
    fitness: z.boolean(),
    nutrition: z.boolean(),
    study: z.boolean(),
    routine: z.boolean(),
    money: z.boolean(),
    leisure: z.boolean(),
    sleep: z.boolean(),
  }),
});

export const profileUpdateSchema = z
  .object({
    display_name: z.string().trim().max(120, 'Máximo 120 caracteres'),
    timezone: z
      .string()
      .trim()
      .min(1, 'Zona horaria requerida')
      .max(64)
      .refine((tz) => {
        try {
          new Intl.DateTimeFormat('es-BO', { timeZone: tz });
          return true;
        } catch {
          return false;
        }
      }, 'Zona horaria IANA inválida'),
    locale: z.string().trim().min(2).max(16),
    currency: z.enum(['BOB', 'USD']),
    default_usd_bob_rate: z
      .number()
      .finite('Ingresa una tasa válida')
      .gt(0, 'La tasa debe ser mayor a 0')
      .lte(1000, 'Tasa fuera de rango'),
    week_starts_on: z.number().int().min(1).max(7),
    day_start_time: z.string().regex(HHMM_REGEX, 'Usa formato HH:MM'),
    day_end_time: z.string().regex(HHMM_REGEX, 'Usa formato HH:MM'),
    checkin_time: z.string().regex(HHMM_REGEX, 'Usa formato HH:MM'),
    theme: z.enum(['dark', 'light', 'system']),
    score_weights: scoreWeightsSchema,
    notification_prefs: notificationPrefsSchema.optional(),
    ai_enabled: z.boolean(),
  })
  .refine((data) => isValidDayWindow(data.day_start_time, data.day_end_time), {
    path: ['day_end_time'],
    message: 'La hora de fin de jornada debe ser posterior a la hora de inicio.',
  });

export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;
