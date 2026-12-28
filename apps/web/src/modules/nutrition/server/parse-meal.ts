import type { AiProvider, AiVisionJsonFailure, AllowedAudioMime } from '@/modules/ai';
import { sumMealItemsMacros } from '@/modules/nutrition/lib/calculations';
import { mealAiRawSchema, sanitizeRawMealPayload } from '@/modules/nutrition/schemas';
import { enrichMealItems } from '@/modules/nutrition/server/enrich-meal-items';
import type { FoodWithServings, MealPhotoDraft, MealSlot } from '@/modules/nutrition/types';

function buildMealParseSystemPrompt(slot?: MealSlot): string {
  return [
    'Eres un analizador nutricional experto para un usuario en La Paz, Bolivia.',
    'Tu tarea es transcribir (si es audio) y desglosar ABSOLUTAMENTE TODOS los alimentos, bebidas, acompañamientos, panes, untables y condimentos mencionados en la comida.',
    'REGLA CRÍTICA: NUNCA resumas un desayuno o plato completo en un solo ítem. Si el usuario menciona "dos panes marraqueta con queso, dos huevos revueltos y un café con leche", debes devolver 4 ítems separados: (1) Pan marraqueta qty=2, (2) Queso criollo boliviano qty=2, (3) Huevo revuelto qty=2, (4) Café con leche qty=1.',
    'Para cada ítem indica:',
    '- name: nombre claro en español.',
    '- quantity: número de unidades/tazas/cucharadas/porciones (si el usuario dice gramos exactos, quantity=1 y explicit_grams=true).',
    '- unit: unidad en singular ("unidad", "tajada", "taza", "vaso", "cucharada", "cucharadita", "plato", "porción", "g", "ml").',
    '- portion_label: etiqueta legible (ej. "2 unidades (140 g)", "1 taza (240 ml)").',
    '- est_grams: peso total estimado en gramos para esa cantidad (NO por unidad).',
    '- explicit_grams: true solo si el usuario dijo explícitamente los gramos/ml.',
    '- search_query_es: término limpio de búsqueda en español (ej. "pan marraqueta", "queso criollo").',
    '- search_query_en: término equivalente en inglés para USDA (ej. "white bread roll", "scrambled egg", "coffee with milk").',
    '- kcal, protein_g, carbs_g, fat_g: estimación inicial razonable para ese est_grams TOTAL.',
    '- is_clean: true si es alimento entero/mínimamente procesado.',
    slot ? `Momento indicado por el usuario: "${slot}".` : 'Infiere slot ("breakfast", "lunch", "dinner", "snack").',
    'Devuelve EXCLUSIVAMENTE un JSON válido con esta forma exacta:',
    '{"transcript":"texto fiel de lo dictado o escrito","meal_label":"Desayuno boliviano con marraqueta y huevo","slot":"breakfast","items":[{"name":"Pan marraqueta","quantity":2,"unit":"unidad","portion_label":"2 unidades (140 g)","est_grams":140,"explicit_grams":false,"search_query_es":"pan marraqueta","search_query_en":"white bread roll","kcal":381,"protein_g":12.3,"carbs_g":77.3,"fat_g":2.0,"is_clean":false}],"is_clean_meal":false,"rule_one_third_ok":false,"confidence":"high","notes":""}',
  ].join('\n');
}

export type ParseMealResult =
  | {
      ok: true;
      draft: MealPhotoDraft;
      meta: {
        provider: AiProvider['name'];
        model: string;
        inputTokens: number;
        outputTokens: number;
        latencyMs: number;
        fallbackUsed: boolean;
      };
    }
  | {
      ok: false;
      failure: AiVisionJsonFailure;
    };

async function finalizeMealDraft(params: {
  rawData: unknown;
  provider: AiProvider;
  fallbackSlot?: MealSlot;
  fallbackTranscript?: string;
  meta: {
    provider: AiProvider['name'];
    model: string;
    inputTokens: number;
    outputTokens: number;
    latencyMs: number;
    fallbackUsed: boolean;
  };
  userFoods?: FoodWithServings[];
  usdaApiKey?: string;
  fetchImpl?: typeof fetch;
  enableExternal?: boolean;
  enableWebLookup?: boolean;
  budgetMs?: number;
}): Promise<ParseMealResult> {
  const parsed = mealAiRawSchema.safeParse(sanitizeRawMealPayload(params.rawData));
  if (!parsed.success) {
    return {
      ok: false,
      failure: {
        ok: false,
        provider: params.meta.provider,
        model: params.meta.model,
        code: 'AI_INVALID_JSON',
        message: 'La IA no devolvió un desglose válido de alimentos. Intenta de nuevo o sé más específico.',
        status: 502,
        latencyMs: params.meta.latencyMs,
        inputTokens: params.meta.inputTokens,
        outputTokens: params.meta.outputTokens,
        debugIssues: parsed.error.issues
          .slice(0, 6)
          .map((issue) => `${issue.path.join('.') || '<root>'}:${issue.code}`),
      },
    };
  }

  const enriched = await enrichMealItems({
    rawItems: parsed.data.items,
    provider: params.provider,
    userFoods: params.userFoods,
    usdaApiKey: params.usdaApiKey,
    fetchImpl: params.fetchImpl,
    enableExternal: params.enableExternal,
    enableWebLookup: params.enableWebLookup,
    budgetMs: params.budgetMs,
  });

  const totals = sumMealItemsMacros(enriched.items);

  return {
    ok: true,
    draft: {
      meal_label: parsed.data.meal_label,
      slot: params.fallbackSlot ?? parsed.data.slot ?? 'lunch',
      transcript: parsed.data.transcript || params.fallbackTranscript || '',
      items: enriched.items,
      total_kcal: totals.kcal,
      total_protein_g: totals.protein_g,
      total_carbs_g: totals.carbs_g,
      total_fat_g: totals.fat_g,
      is_clean_meal: parsed.data.is_clean_meal,
      rule_one_third_ok: parsed.data.rule_one_third_ok,
      confidence: parsed.data.confidence,
      notes: parsed.data.notes,
      sources_used: enriched.sourcesUsed,
    },
    meta: params.meta,
  };
}

export async function parseMealFromText(options: {
  provider: AiProvider;
  text: string;
  slot?: MealSlot;
  userFoods?: FoodWithServings[];
  usdaApiKey?: string;
  fetchImpl?: typeof fetch;
  enableExternal?: boolean;
  enableWebLookup?: boolean;
  budgetMs?: number;
}): Promise<ParseMealResult> {
  const result = await options.provider.generateTextJson({
    feature: 'nutrition_parse_meal_text',
    systemPrompt: buildMealParseSystemPrompt(options.slot),
    userPrompt: `Comida descrita por el usuario:\n${options.text}`,
    maxOutputTokens: 2500,
    temperature: 0.1,
    timeoutMs: 15_000,
  });

  if (!result.ok) {
    return { ok: false, failure: result };
  }

  return finalizeMealDraft({
    rawData: result.data,
    provider: options.provider,
    fallbackSlot: options.slot,
    fallbackTranscript: options.text,
    meta: {
      provider: result.provider,
      model: result.model,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      latencyMs: result.latencyMs,
      fallbackUsed: result.fallbackUsed,
    },
    userFoods: options.userFoods,
    usdaApiKey: options.usdaApiKey,
    fetchImpl: options.fetchImpl,
    enableExternal: options.enableExternal,
    enableWebLookup: options.enableWebLookup,
  });
}

export async function parseMealFromAudio(options: {
  provider: AiProvider;
  audioBytes: Uint8Array;
  mimeType: AllowedAudioMime;
  slot?: MealSlot;
  userFoods?: FoodWithServings[];
  usdaApiKey?: string;
  fetchImpl?: typeof fetch;
  enableExternal?: boolean;
  enableWebLookup?: boolean;
  budgetMs?: number;
}): Promise<ParseMealResult> {
  const audioBase64 = Buffer.from(options.audioBytes).toString('base64');

  const result = await options.provider.generateAudioJson({
    feature: 'nutrition_parse_meal_audio',
    systemPrompt: buildMealParseSystemPrompt(options.slot),
    userPrompt:
      'Transcribe este audio en español y separa TODOS los alimentos, bebidas y cantidades en el JSON solicitado.',
    audioBase64,
    mimeType: options.mimeType,
    maxOutputTokens: 2500,
    timeoutMs: 15_000,
  });

  if (!result.ok) {
    return { ok: false, failure: result };
  }

  return finalizeMealDraft({
    rawData: result.data,
    provider: options.provider,
    fallbackSlot: options.slot,
    meta: {
      provider: result.provider,
      model: result.model,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      latencyMs: result.latencyMs,
      fallbackUsed: result.fallbackUsed,
    },
    userFoods: options.userFoods,
    usdaApiKey: options.usdaApiKey,
    fetchImpl: options.fetchImpl,
    enableExternal: options.enableExternal,
    enableWebLookup: options.enableWebLookup,
  });
}
