import { z } from 'zod';

const timeHHMMPattern = /^([01]\d|2[0-3]):[0-5]\d$/;
const localDatePattern = /^\d{4}-\d{2}-\d{2}$/;
const schedulerNamePattern = /^[a-zA-Z0-9._-]{4,64}$/;
const deviceIdPattern = /^[a-zA-Z0-9._:-]{8,128}$/;
const safeTargetUrlPattern = /^\/[a-zA-Z0-9/_?=&-]*$/;

export const pushPlatformSchema = z.enum(['android', 'desktop', 'ios', 'other']);

export const pushSubscribeSchema = z.object({
  deviceId: z.string().trim().regex(deviceIdPattern, 'Identificador de dispositivo inválido.'),
  label: z.string().trim().min(1, 'Asigna un nombre al dispositivo.').max(80),
  platform: pushPlatformSchema.default('android'),
  subscription: z.object({
    endpoint: z
      .string()
      .trim()
      .url('Endpoint push inválido.')
      .refine((val) => {
        try {
          return new URL(val).protocol === 'https:';
        } catch {
          return false;
        }
      }, 'El endpoint push debe usar HTTPS.'),
    keys: z.object({
      p256dh: z.string().trim().min(16, 'Clave p256dh inválida.'),
      auth: z.string().trim().min(8, 'Clave auth inválida.'),
    }),
  }),
});

export const pushUnsubscribeSchema = z.object({
  deviceId: z.string().trim().regex(deviceIdPattern, 'Identificador de dispositivo inválido.'),
});

export const pushTestSchema = z.object({
  title: z.string().trim().min(1).max(140).optional(),
  body: z.string().trim().max(500).optional(),
  url: z
    .string()
    .trim()
    .regex(safeTargetUrlPattern, 'Ruta interna inválida.')
    .refine((val) => !val.startsWith('//'), 'Ruta interna inválida.')
    .optional(),
});

export const reminderModeSchema = z.enum(['once', 'daily', 'weekly']);
export const reminderStatusSchema = z.enum(['scheduled', 'paused', 'fired', 'cancelled']);
export const reminderSourceTypeSchema = z.enum([
  'manual',
  'schedule_block',
  'habit',
  'task',
  'subscription',
  'cooldown',
]);

export const reminderScheduleSyncSchema = z
  .object({
    reminderId: z.string().uuid().optional(),
    schedulerName: z.string().trim().regex(schedulerNamePattern, 'Nombre de scheduler inválido.'),
    title: z.string().trim().min(1, 'Escribe un título.').max(140),
    body: z.string().trim().max(500).default(''),
    mode: reminderModeSchema,
    localDate: z.string().trim().regex(localDatePattern, 'Fecha local inválida.').optional().nullable(),
    localTime: z.string().trim().regex(timeHHMMPattern, 'Hora inválida (usa HH:MM).'),
    weekdays: z.array(z.number().int().min(1).max(7)).max(7).default([]),
    targetUrl: z
      .string()
      .trim()
      .regex(safeTargetUrlPattern, 'Ruta interna inválida.')
      .refine((val) => !val.startsWith('//'), 'Ruta interna inválida.')
      .default('/hoy'),
    timezone: z.string().trim().min(1).max(64).default('America/La_Paz'),
  })
  .superRefine((val, ctx) => {
    if (val.mode === 'once' && !val.localDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['localDate'],
        message: 'Selecciona la fecha para un recordatorio único.',
      });
    }
    if (val.mode === 'weekly' && val.weekdays.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['weekdays'],
        message: 'Selecciona al menos un día de la semana.',
      });
    }
  });

export const reminderScheduleDeleteSchema = z.object({
  schedulerName: z.string().trim().regex(schedulerNamePattern, 'Nombre de scheduler inválido.'),
});
