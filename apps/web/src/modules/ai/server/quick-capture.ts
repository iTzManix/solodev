import { z } from 'zod';
import type {
  AiProvider,
  AiVisionJsonFailure,
  AllowedAudioMime,
} from '@/modules/ai/types';

const localDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (YYYY-MM-DD)');
const timeHHMMSchema = z.string().regex(/^\d{2}:\d{2}$/, 'Hora inválida (HH:MM)');

export const quickCaptureTextRequestSchema = z.object({
  text: z.string().trim().min(2, 'Escribe al menos 2 caracteres.').max(1000),
  localDate: localDateSchema,
});

const transactionDraftSchema = z.object({
  kind: z.literal('transaction'),
  tx_kind: z.enum(['expense', 'income', 'transfer']).default('expense'),
  amount: z.number().positive().max(999_999_999),
  currency: z.enum(['BOB', 'USD']).default('BOB'),
  local_date: localDateSchema,
  description: z.string().trim().max(200).default(''),
  merchant: z.string().trim().max(120).default(''),
  notes: z.string().trim().max(1000).default(''),
});

const quickCaptureMealItemRawSchema = z.object({
  name: z.string().trim().min(1).max(160),
  quantity: z.coerce.number().finite().gt(0).max(10000).optional(),
  unit: z.string().trim().max(40).optional(),
  portion_label: z.string().trim().max(120).optional(),
  est_grams: z.coerce.number().finite().min(1).max(5000).default(100),
  explicit_grams: z.boolean().optional(),
  search_query_es: z.string().trim().max(120).optional(),
  search_query_en: z.string().trim().max(120).optional(),
  kcal: z.coerce.number().finite().min(0).max(5000).default(0),
  protein_g: z.coerce.number().finite().min(0).max(400).default(0),
  carbs_g: z.coerce.number().finite().min(0).max(600).default(0),
  fat_g: z.coerce.number().finite().min(0).max(400).default(0),
  is_clean: z.boolean().optional(),
});

const mealDraftSchema = z.object({
  kind: z.literal('meal'),
  slot: z.enum(['breakfast', 'lunch', 'dinner', 'snack']).default('lunch'),
  label: z.string().trim().min(1).max(200),
  local_date: localDateSchema,
  kcal: z.number().min(0).max(10000).nullable().default(null),
  protein_g: z.number().min(0).max(1000).nullable().default(null),
  carbs_g: z.number().min(0).max(2000).nullable().default(null),
  fat_g: z.number().min(0).max(1000).nullable().default(null),
  is_clean_meal: z.boolean().default(true),
  rule_one_third_ok: z.boolean().default(false),
  items: z.array(quickCaptureMealItemRawSchema).max(20).optional(),
  notes: z.string().trim().max(1000).default(''),
});

const taskDraftSchema = z.object({
  kind: z.literal('task'),
  title: z.string().trim().min(1).max(200),
  planned_date: localDateSchema.nullable().default(null),
  priority: z
    .number()
    .int()
    .min(1)
    .max(4)
    .transform((n) => n as 1 | 2 | 3 | 4)
    .default(2),
  estimate_min: z.number().int().min(1).max(1440).nullable().default(null),
  notes: z.string().trim().max(2000).default(''),
});

const scheduleBlockDraftSchema = z.object({
  kind: z.literal('schedule_block'),
  title: z.string().trim().min(1).max(200),
  local_date: localDateSchema,
  start_time: timeHHMMSchema,
  end_time: timeHHMMSchema,
  is_key_block: z.boolean().default(false),
  location: z.string().trim().max(200).default(''),
  notes: z.string().trim().max(1000).default(''),
});

const journalNoteDraftSchema = z.object({
  kind: z.literal('journal_note'),
  local_date: localDateSchema,
  title: z.string().trim().max(200).default(''),
  content_md: z.string().trim().min(1).max(5000),
  tags: z.array(z.string().trim().min(1).max(32)).max(8).default([]),
});

export const quickCaptureDraftSchema = z.discriminatedUnion('kind', [
  transactionDraftSchema,
  mealDraftSchema,
  taskDraftSchema,
  scheduleBlockDraftSchema,
  journalNoteDraftSchema,
]);

export const quickCaptureModelResponseSchema = z.object({
  transcript: z.string().trim().min(1).max(2000),
  confidence: z.enum(['high', 'medium', 'low']).default('medium'),
  draft: quickCaptureDraftSchema,
});

function buildSystemPrompt(localDate: string): string {
  return `Eres el capturador universal de solodev (usuario en La Paz, Bolivia; hoy es ${localDate}).
Tu trabajo es convertir UNA frase corta (texto o audio) en un borrador estructurado para que el usuario lo confirme.
Devuelve EXCLUSIVAMENTE un objeto JSON válido con esta forma exacta:
{
  "transcript": "Texto limpio fiel de lo que dijo o escribió el usuario",
  "confidence": "high" | "medium" | "low",
  "draft": { ... uno de los 5 tipos abajo ... }
}

Tipos permitidos en "draft":
1. Dinero (si menciona gasto, compra, pago, ingreso, cobro, transferencia, bs, bolivianos, dólares, usd):
   { "kind": "transaction", "tx_kind": "expense"|"income"|"transfer", "amount": number>0, "currency": "BOB"|"USD", "local_date": "YYYY-MM-DD", "description": "string", "merchant": "string", "notes": "" }
   - Moneda por defecto: "BOB". Usa "USD" solo si menciona dólares, $, o USD.
   - Si no menciona fecha explícita, usa "${localDate}".
2. Comida (si describe comida/bebida/alimento ingerido sin ser un gasto):
   { "kind": "meal", "slot": "breakfast"|"lunch"|"dinner"|"snack", "label": "Resumen breve de la comida", "local_date": "YYYY-MM-DD", "kcal": number|null, "protein_g": number|null, "carbs_g": number|null, "fat_g": number|null, "is_clean_meal": boolean, "rule_one_third_ok": boolean, "items": [{ "name": "Pan marraqueta", "quantity": 2, "unit": "unidad", "portion_label": "2 unidades (140 g)", "est_grams": 140, "explicit_grams": false, "search_query_es": "pan marraqueta", "search_query_en": "white bread roll", "kcal": 381, "protein_g": 12.3, "carbs_g": 77.3, "fat_g": 2.0, "is_clean": false }], "notes": "" }
   - REGLA CRÍTICA PARA COMIDAS: Desglosa ABSOLUTAMENTE TODOS los alimentos, bebidas y acompañamientos mencionados en "items" como entradas separadas (nunca colapses todo un desayuno en 1 solo ítem).
   - Para cada ítem estima est_grams TOTAL para la cantidad indicada y kcal/macros iniciales razonables; si no menciona fecha explícita usa "${localDate}".
3. Tarea (si es un pendiente por hacer):
   { "kind": "task", "title": "string", "planned_date": "YYYY-MM-DD"|null, "priority": 1|2|3|4, "estimate_min": number|null, "notes": "" }
4. Bloque horario (si incluye hora de inicio o rango horario en un día):
   { "kind": "schedule_block", "title": "string", "local_date": "YYYY-MM-DD", "start_time": "HH:MM", "end_time": "HH:MM", "is_key_block": boolean, "location": "", "notes": "" }
   - Si solo dice hora de inicio, asume 60 min de duración.
5. Nota / Diario (si es una reflexión, idea o nota personal):
   { "kind": "journal_note", "local_date": "YYYY-MM-DD", "title": "string", "content_md": "string", "tags": ["tag1"] }

Reglas:
- Responde siempre en español natural conservando términos técnicos en inglés (ej. Go, PR, Docker, API).
- No inventes datos financieros ni personales que no estén en la entrada.`;
}

function bytesToBase64(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64');
}

function sanitizeQuickCapturePayload(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object') return raw;
  const obj = raw as Record<string, unknown>;
  const draft = obj.draft;
  if (!draft || typeof draft !== 'object') return raw;
  const d = draft as Record<string, unknown>;
  if (d.kind !== 'meal') return raw;

  const gramUnits = new Set(['g', 'gr', 'gramo', 'gramos', 'ml', 'cc']);
  const items = Array.isArray(d.items)
    ? d.items
        .filter((it): it is Record<string, unknown> => Boolean(it && typeof it === 'object'))
        .slice(0, 20)
        .map((it) => {
          const unit = typeof it.unit === 'string' && it.unit.trim() ? it.unit.trim().slice(0, 40) : 'porción';
          const qtyNum = typeof it.quantity === 'number' ? it.quantity : Number.parseFloat(String(it.quantity ?? '1'));
          const safeQty = Number.isFinite(qtyNum) && qtyNum > 0 ? Math.min(10000, qtyNum) : 1;
          const gramsNum = typeof it.est_grams === 'number' ? it.est_grams : Number.parseFloat(String(it.est_grams ?? '100'));
          let estGrams = Number.isFinite(gramsNum) && gramsNum >= 1 ? Math.min(5000, gramsNum) : 100;
          let explicitGrams = typeof it.explicit_grams === 'boolean' ? it.explicit_grams : undefined;
          if (gramUnits.has(unit.toLowerCase()) && safeQty > 1) {
            explicitGrams = true;
            estGrams = Math.min(5000, Math.max(estGrams, safeQty));
          }
          return {
            name: typeof it.name === 'string' && it.name.trim() ? it.name.trim().slice(0, 160) : 'Alimento',
            quantity: safeQty,
            unit,
            portion_label: typeof it.portion_label === 'string' ? it.portion_label.trim().slice(0, 120) : undefined,
            est_grams: estGrams,
            explicit_grams: explicitGrams,
            search_query_es: typeof it.search_query_es === 'string' ? it.search_query_es.trim().slice(0, 120) : undefined,
            search_query_en: typeof it.search_query_en === 'string' ? it.search_query_en.trim().slice(0, 120) : undefined,
            kcal: Math.min(5000, Math.max(0, Number(it.kcal) || 0)),
            protein_g: Math.min(400, Math.max(0, Number(it.protein_g) || 0)),
            carbs_g: Math.min(600, Math.max(0, Number(it.carbs_g) || 0)),
            fat_g: Math.min(400, Math.max(0, Number(it.fat_g) || 0)),
            is_clean: typeof it.is_clean === 'boolean' ? it.is_clean : undefined,
          };
        })
    : undefined;

  return {
    ...obj,
    draft: {
      ...d,
      ...(items ? { items } : {}),
    },
  };
}

export async function parseQuickCaptureText(params: {
  provider: AiProvider;
  text: string;
  localDate: string;
}): Promise<
  | {
      ok: true;
      parsed: z.infer<typeof quickCaptureModelResponseSchema>;
      meta: {
        provider: AiProvider['name'];
        model: string;
        inputTokens: number;
        outputTokens: number;
        latencyMs: number;
        fallbackUsed: boolean;
      };
    }
  | { ok: false; failure: AiVisionJsonFailure }
> {
  const res = await params.provider.generateTextJson({
    feature: 'ai_quick_capture_text',
    systemPrompt: buildSystemPrompt(params.localDate),
    userPrompt: `Entrada del usuario:\n${params.text}`,
    maxOutputTokens: 1500,
    temperature: 0.1,
    timeoutMs: 15_000,
  });

  if (!res.ok) return { ok: false, failure: res };

  const validated = quickCaptureModelResponseSchema.safeParse(sanitizeQuickCapturePayload(res.data));
  if (!validated.success) {
    return {
      ok: false,
      failure: {
        ok: false,
        provider: res.provider,
        model: res.model,
        code: 'AI_INVALID_JSON',
        message: 'No pude interpretar esa frase como un registro válido. Intenta ser más específico.',
        status: 502,
        latencyMs: res.latencyMs,
        inputTokens: res.inputTokens,
        outputTokens: res.outputTokens,
      },
    };
  }

  return {
    ok: true,
    parsed: validated.data,
    meta: {
      provider: res.provider,
      model: res.model,
      inputTokens: res.inputTokens,
      outputTokens: res.outputTokens,
      latencyMs: res.latencyMs,
      fallbackUsed: res.fallbackUsed,
    },
  };
}

export async function parseQuickCaptureAudio(params: {
  provider: AiProvider;
  audioBytes: Uint8Array;
  mimeType: AllowedAudioMime;
  localDate: string;
}): Promise<
  | {
      ok: true;
      parsed: z.infer<typeof quickCaptureModelResponseSchema>;
      meta: {
        provider: AiProvider['name'];
        model: string;
        inputTokens: number;
        outputTokens: number;
        latencyMs: number;
        fallbackUsed: boolean;
      };
    }
  | { ok: false; failure: AiVisionJsonFailure }
> {
  const res = await params.provider.generateAudioJson({
    feature: 'ai_quick_capture_audio',
    systemPrompt: buildSystemPrompt(params.localDate),
    userPrompt: 'Transcribe este audio corto en español y clasifícalo en el JSON solicitado.',
    audioBase64: bytesToBase64(params.audioBytes),
    mimeType: params.mimeType,
    maxOutputTokens: 2048,
    timeoutMs: 15_000,
  });

  if (!res.ok) return { ok: false, failure: res };

  const validated = quickCaptureModelResponseSchema.safeParse(sanitizeQuickCapturePayload(res.data));
  if (!validated.success) {
    return {
      ok: false,
      failure: {
        ok: false,
        provider: res.provider,
        model: res.model,
        code: 'AI_INVALID_JSON',
        message: 'No pude estructurar el audio en un registro válido. Intenta de nuevo o escríbelo.',
        status: 502,
        latencyMs: res.latencyMs,
        inputTokens: res.inputTokens,
        outputTokens: res.outputTokens,
      },
    };
  }

  return {
    ok: true,
    parsed: validated.data,
    meta: {
      provider: res.provider,
      model: res.model,
      inputTokens: res.inputTokens,
      outputTokens: res.outputTokens,
      latencyMs: res.latencyMs,
      fallbackUsed: res.fallbackUsed,
    },
  };
}
