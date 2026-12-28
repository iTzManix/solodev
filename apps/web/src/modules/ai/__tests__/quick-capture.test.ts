import { describe, expect, test } from 'bun:test';
import {
  parseQuickCaptureAudio,
  parseQuickCaptureText,
  quickCaptureModelResponseSchema,
} from '@/modules/ai/server/quick-capture';
import { transcribeAudioBuffer } from '@/modules/ai/server/transcribe';
import type { AiProvider } from '@/modules/ai/types';

function makeMockProvider(data: unknown): AiProvider {
  return {
    name: 'gemini',
    async generateVisionJson() {
      throw new Error('unused');
    },
    async generateAudioJson() {
      return {
        ok: true,
        provider: 'gemini',
        model: 'gemini-3.1-flash-lite',
        data,
        inputTokens: 120,
        outputTokens: 60,
        latencyMs: 180,
        fallbackUsed: false,
      };
    },
    async generateTextJson() {
      return {
        ok: true,
        provider: 'gemini',
        model: 'gemini-3.1-flash-lite',
        data,
        inputTokens: 100,
        outputTokens: 55,
        latencyMs: 140,
        fallbackUsed: false,
      };
    },
  };
}

describe('modules/ai/server/quick-capture & transcribe', () => {
  test('validates all 5 quick-capture draft kinds', () => {
    const samples = [
      {
        transcript: 'Gasté 35 bs en almuerzo',
        confidence: 'high',
        draft: {
          kind: 'transaction',
          tx_kind: 'expense',
          amount: 35,
          currency: 'BOB',
          local_date: '2026-12-24',
          description: 'Almuerzo',
          merchant: '',
          notes: '',
        },
      },
      {
        transcript: 'Almorcé pollo con arroz y ensalada',
        confidence: 'medium',
        draft: {
          kind: 'meal',
          slot: 'lunch',
          label: 'Pollo con arroz y ensalada',
          local_date: '2026-12-24',
          kcal: 620,
          protein_g: 48,
          carbs_g: 60,
          fat_g: 16,
          is_clean_meal: true,
          rule_one_third_ok: true,
          notes: '',
        },
      },
      {
        transcript: 'Tarea revisar PR de Go hoy',
        confidence: 'high',
        draft: {
          kind: 'task',
          title: 'Revisar PR de Go',
          planned_date: '2026-12-24',
          priority: 2,
          estimate_min: 30,
          notes: '',
        },
      },
      {
        transcript: 'Reunión mañana de 10 a 11',
        confidence: 'high',
        draft: {
          kind: 'schedule_block',
          title: 'Reunión',
          local_date: '2026-12-25',
          start_time: '10:00',
          end_time: '11:00',
          is_key_block: false,
          location: '',
          notes: '',
        },
      },
      {
        transcript: 'Nota hoy me sentí muy enfocado en Go',
        confidence: 'high',
        draft: {
          kind: 'journal_note',
          local_date: '2026-12-24',
          title: 'Enfoque en Go',
          content_md: 'Hoy me sentí muy enfocado en Go.',
          tags: ['enfoque', 'go'],
        },
      },
    ];

    for (const sample of samples) {
      expect(quickCaptureModelResponseSchema.safeParse(sample).success).toBe(true);
    }
  });

  test('parseQuickCaptureText and parseQuickCaptureAudio parse valid drafts and reject malformed JSON', async () => {
    const okProvider = makeMockProvider({
      transcript: 'Gasté 20 bs en pasaje',
      confidence: 'high',
      draft: {
        kind: 'transaction',
        tx_kind: 'expense',
        amount: 20,
        currency: 'BOB',
        local_date: '2026-12-24',
        description: 'Pasaje',
        merchant: '',
        notes: '',
      },
    });

    const textRes = await parseQuickCaptureText({
      provider: okProvider,
      text: 'Gasté 20 bs en pasaje',
      localDate: '2026-12-24',
    });
    expect(textRes.ok).toBe(true);

    const audioRes = await parseQuickCaptureAudio({
      provider: okProvider,
      audioBytes: new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]),
      mimeType: 'audio/webm',
      localDate: '2026-12-24',
    });
    expect(audioRes.ok).toBe(true);

    const badProvider = makeMockProvider({ transcript: 'x', draft: { kind: 'unknown' } });
    const badRes = await parseQuickCaptureText({
      provider: badProvider,
      text: 'algo raro',
      localDate: '2026-12-24',
    });
    expect(badRes.ok).toBe(false);
    if (!badRes.ok) {
      expect(badRes.failure.code).toBe('AI_INVALID_JSON');
    }
  });

  test('transcribeAudioBuffer validates output text', async () => {
    const ok = await transcribeAudioBuffer({
      provider: makeMockProvider({ text: 'Hoy cerré el MVP en Go.' }),
      audioBytes: new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]),
      mimeType: 'audio/webm',
      context: 'journal',
    });
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.text).toBe('Hoy cerré el MVP en Go.');

    const bad = await transcribeAudioBuffer({
      provider: makeMockProvider({ text: '   ' }),
      audioBytes: new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]),
      mimeType: 'audio/webm',
    });
    expect(bad.ok).toBe(false);
  });

  test('validates multi-item meal quick-capture drafts', () => {
    const sample = {
      transcript: '2 panes marraqueta con queso y un café con leche',
      confidence: 'high',
      draft: {
        kind: 'meal',
        slot: 'breakfast',
        label: 'Desayuno con marraqueta',
        local_date: '2026-12-28',
        kcal: 708,
        protein_g: 31.8,
        carbs_g: 87,
        fat_g: 24.7,
        is_clean_meal: false,
        rule_one_third_ok: false,
        items: [
          {
            name: 'Pan marraqueta',
            quantity: 2,
            unit: 'unidad',
            est_grams: 140,
            kcal: 380.8,
            protein_g: 12.3,
            carbs_g: 77.3,
            fat_g: 2.0,
          },
          {
            name: 'Café con leche',
            quantity: 1,
            unit: 'taza',
            est_grams: 240,
            kcal: 91.2,
            protein_g: 4.3,
            carbs_g: 7.7,
            fat_g: 4.3,
          },
        ],
        notes: '',
      },
    };
    const parsed = quickCaptureModelResponseSchema.safeParse(sample);
    expect(parsed.success).toBe(true);
    if (parsed.success && parsed.data.draft.kind === 'meal') {
      expect(parsed.data.draft.items?.length).toBe(2);
    }
  });

  test('sanitizes messy Gemini audio responses (nulls, Spanish slot/kind, flat root, string numbers)', async () => {
    const messyProvider = makeMockProvider({
      transcript: 'Almuerzo, dos platos de ají de lenteja',
      confidence: 'alta',
      draft: {
        kind: 'almuerzo',
        slot: 'almuerzo',
        meal_label: 'Ají de lenteja',
        local_date: null,
        kcal: '700',
        protein_g: '36',
        carbs_g: null,
        fat_g: 12,
        is_clean_meal: null,
        rule_one_third_ok: null,
        notes: null,
        items: [
          {
            name: 'Ají de lenteja',
            quantity: 2,
            unit: 'plato',
            est_grams: 700,
            kcal: '700',
            protein_g: 36,
            carbs_g: 110,
            fat_g: 12,
            portion_label: null,
            search_query_es: null,
            search_query_en: null,
          },
        ],
      },
    });

    const res = await parseQuickCaptureAudio({
      provider: messyProvider,
      audioBytes: new Uint8Array([0x52, 0x49, 0x46, 0x46]),
      mimeType: 'audio/wav',
      localDate: '2026-12-28',
    });
    expect(res.ok).toBe(true);
    if (res.ok && res.parsed.draft.kind === 'meal') {
      expect(res.parsed.confidence).toBe('high');
      expect(res.parsed.draft.slot).toBe('lunch');
      expect(res.parsed.draft.label).toBe('Ají de lenteja');
      expect(res.parsed.draft.local_date).toBe('2026-12-28');
      expect(res.parsed.draft.kcal).toBe(700);
      expect(res.parsed.draft.carbs_g).toBeNull();
      expect(res.parsed.draft.notes).toBe('');
      expect(res.parsed.draft.is_clean_meal).toBe(true);
      expect(res.parsed.draft.rule_one_third_ok).toBe(false);
    }

    // Also accepts root-level draft object without { draft } wrapper
    const flatProvider = makeMockProvider({
      kind: 'meal',
      slot: 'lunch',
      meal_label: 'Ají de lenteja',
      notes: null,
      items: [{ name: 'Ají de lenteja', quantity: 2, unit: 'plato', est_grams: 700, kcal: 700, protein_g: 36, carbs_g: 110, fat_g: 12 }],
    });
    const flatRes = await parseQuickCaptureAudio({
      provider: flatProvider,
      audioBytes: new Uint8Array([0x52, 0x49, 0x46, 0x46]),
      mimeType: 'audio/wav',
      localDate: '2026-12-28',
    });
    expect(flatRes.ok).toBe(true);
    if (flatRes.ok && flatRes.parsed.draft.kind === 'meal') {
      expect(flatRes.parsed.draft.label).toBe('Ají de lenteja');
      expect(flatRes.parsed.transcript.length).toBeGreaterThan(0);
    }
  });
});
