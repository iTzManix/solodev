import { describe, expect, test } from 'bun:test';
import {
  bookNoteSchema,
  bookSchema,
  journalEntrySchema,
  meditationSessionSchema,
  readingSessionSchema,
} from '@/modules/mind/schemas';

const SAMPLE_UUID = '11111111-1111-4111-8111-111111111111';

describe('mind/schemas', () => {
  test('bookSchema enforces current_page <= total_pages', () => {
    const ok = bookSchema.safeParse({
      title: 'Clean Architecture',
      author: 'Robert C. Martin',
      total_pages: 432,
      current_page: 120,
      status: 'reading',
      reading_order: 1,
    });
    expect(ok.success).toBe(true);

    const fail = bookSchema.safeParse({
      title: 'Clean Architecture',
      total_pages: 100,
      current_page: 101,
      status: 'reading',
    });
    expect(fail.success).toBe(false);
  });

  test('readingSessionSchema enforces page_to >= page_from and positive minutes', () => {
    const ok = readingSessionSchema.safeParse({
      book_id: SAMPLE_UUID,
      local_date: '2026-12-23',
      minutes: 30,
      page_from: 20,
      page_to: 45,
      note: 'Buen capítulo',
      mark_finished: false,
    });
    expect(ok.success).toBe(true);

    expect(
      readingSessionSchema.safeParse({
        book_id: SAMPLE_UUID,
        local_date: '2026-12-23',
        minutes: 0,
        page_from: 10,
        page_to: 20,
      }).success,
    ).toBe(false);

    expect(
      readingSessionSchema.safeParse({
        book_id: SAMPLE_UUID,
        local_date: '2026-12-23',
        minutes: 15,
        page_from: 30,
        page_to: 25,
      }).success,
    ).toBe(false);
  });

  test('bookNoteSchema enforces 10,000 char limit', () => {
    expect(
      bookNoteSchema.safeParse({
        book_id: SAMPLE_UUID,
        kind: 'quote',
        content_md: 'Cita breve',
      }).success,
    ).toBe(true);

    expect(
      bookNoteSchema.safeParse({
        book_id: SAMPLE_UUID,
        kind: 'idea',
        content_md: 'a'.repeat(10001),
      }).success,
    ).toBe(false);
  });

  test('journalEntrySchema accepts all 4 templates and enforces 50,000 char limit', () => {
    for (const tpl of ['free', 'reflection', 'daily_review', 'weekly_review'] as const) {
      const res = journalEntrySchema.safeParse({
        local_date: '2026-12-23',
        title: 'Entrada',
        template_kind: tpl,
        content_md: 'Contenido de prueba',
        mood: 4,
        energy: 4,
        tags: ['enfoque'],
      });
      expect(res.success).toBe(true);
    }

    expect(
      journalEntrySchema.safeParse({
        local_date: '2026-12-23',
        template_kind: 'free',
        content_md: 'x'.repeat(50001),
      }).success,
    ).toBe(false);
  });

  test('meditationSessionSchema enforces minutes range 1..600', () => {
    expect(
      meditationSessionSchema.safeParse({
        local_date: '2026-12-23',
        minutes: 15,
        technique: 'Respiración',
      }).success,
    ).toBe(true);

    expect(
      meditationSessionSchema.safeParse({
        local_date: '2026-12-23',
        minutes: 0,
      }).success,
    ).toBe(false);

    expect(
      meditationSessionSchema.safeParse({
        local_date: '2026-12-23',
        minutes: 601,
      }).success,
    ).toBe(false);
  });
});
