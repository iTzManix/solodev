import { z } from 'zod';

const LOCAL_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const BOOK_STATUSES = ['to_read', 'reading', 'finished', 'dropped'] as const;
export const BOOK_NOTE_KINDS = ['quote', 'idea', 'summary'] as const;
export const JOURNAL_TEMPLATE_KINDS = [
  'free',
  'reflection',
  'daily_review',
  'weekly_review',
] as const;

export const bookSchema = z
  .object({
    id: z.uuid().optional(),
    title: z.string().trim().min(1, 'El título es obligatorio').max(200, 'Máximo 200 caracteres'),
    author: z.string().trim().max(200, 'Máximo 200 caracteres').default(''),
    total_pages: z
      .number()
      .int('Debe ser un número entero')
      .min(1, 'Mínimo 1 página')
      .max(20000, 'Máximo 20 000 páginas')
      .nullable()
      .default(null),
    current_page: z
      .number()
      .int('Debe ser un número entero')
      .min(0, 'No puede ser negativa')
      .max(20000, 'Máximo 20 000 páginas')
      .default(0),
    status: z.enum(BOOK_STATUSES).default('to_read'),
    reading_order: z
      .number()
      .int('Debe ser un número entero')
      .min(1, 'Mínimo 1')
      .max(999, 'Máximo 999')
      .nullable()
      .default(null),
    cycle_id: z.uuid().nullable().default(null),
    rating: z.number().int().min(1).max(5).nullable().default(null),
    notes: z.string().trim().max(10000, 'Máximo 10 000 caracteres').default(''),
  })
  .refine(
    (data) => data.total_pages === null || data.current_page <= data.total_pages,
    {
      path: ['current_page'],
      message: 'La página actual no puede superar el total de páginas.',
    },
  );

export type BookInput = z.infer<typeof bookSchema>;

export const readingSessionSchema = z
  .object({
    book_id: z.uuid('Selecciona un libro válido'),
    local_date: z.string().regex(LOCAL_DATE_REGEX, 'Fecha inválida (YYYY-MM-DD)'),
    minutes: z
      .number()
      .int('Usa minutos enteros')
      .min(1, 'Mínimo 1 minuto')
      .max(1440, 'Máximo 1440 minutos'),
    page_from: z
      .number()
      .int('Usa páginas enteras')
      .min(0, 'No puede ser negativa')
      .max(20000, 'Máximo 20 000'),
    page_to: z
      .number()
      .int('Usa páginas enteras')
      .min(0, 'No puede ser negativa')
      .max(20000, 'Máximo 20 000'),
    note: z.string().trim().max(2000, 'Máximo 2 000 caracteres').default(''),
    mark_finished: z.boolean().default(false),
  })
  .refine((data) => data.page_to >= data.page_from, {
    path: ['page_to'],
    message: 'La página final debe ser igual o mayor que la inicial.',
  });

export type ReadingSessionInput = z.infer<typeof readingSessionSchema>;

export const bookNoteSchema = z.object({
  id: z.uuid().optional(),
  book_id: z.uuid('Libro inválido'),
  chapter: z.string().trim().max(200, 'Máximo 200 caracteres').default(''),
  page: z
    .number()
    .int('Debe ser un entero')
    .min(0, 'No puede ser negativa')
    .max(20000, 'Máximo 20 000')
    .nullable()
    .default(null),
  kind: z.enum(BOOK_NOTE_KINDS).default('idea'),
  content_md: z
    .string()
    .trim()
    .min(1, 'Escribe el contenido de la nota')
    .max(10000, 'Máximo 10 000 caracteres'),
});

export type BookNoteInput = z.infer<typeof bookNoteSchema>;

export const journalEntrySchema = z.object({
  id: z.uuid().optional(),
  local_date: z.string().regex(LOCAL_DATE_REGEX, 'Fecha inválida (YYYY-MM-DD)'),
  title: z.string().trim().max(200, 'Máximo 200 caracteres').default(''),
  template_kind: z.enum(JOURNAL_TEMPLATE_KINDS).default('free'),
  content_md: z
    .string()
    .trim()
    .min(1, 'Escribe algo en tu entrada')
    .max(50000, 'Máximo 50 000 caracteres'),
  mood: z.number().int().min(1).max(5).nullable().default(null),
  energy: z.number().int().min(1).max(5).nullable().default(null),
  tags: z.array(z.string().trim().min(1).max(32)).max(12, 'Máximo 12 etiquetas').default([]),
});

export type JournalEntryInput = z.infer<typeof journalEntrySchema>;

export const meditationSessionSchema = z.object({
  local_date: z.string().regex(LOCAL_DATE_REGEX, 'Fecha inválida (YYYY-MM-DD)'),
  minutes: z
    .number()
    .int('Usa minutos enteros')
    .min(1, 'Mínimo 1 minuto')
    .max(600, 'Máximo 600 minutos'),
  technique: z.string().trim().max(100, 'Máximo 100 caracteres').default(''),
  note: z.string().trim().max(2000, 'Máximo 2 000 caracteres').default(''),
});

export type MeditationSessionInput = z.infer<typeof meditationSessionSchema>;
