import { describe, expect, test } from 'bun:test';
import type { AiProvider } from '@/modules/ai';
import {
  rescaleMealItemByGrams,
  rescaleMealItemByQuantity,
} from '@/modules/nutrition/lib/calculations';
import { parseMealFromAudio, parseMealFromText } from '@/modules/nutrition/server/parse-meal';
import { parseMealPhotoBuffer } from '@/modules/nutrition/server/parse-meal-photo';
import { lookupFoodsOnWeb } from '@/modules/nutrition/server/web-nutrition-lookup';
import type { FoodWithServings } from '@/modules/nutrition/types';

function createStubProvider(handlers: {
  text?: (userPrompt: string) => unknown;
  audio?: () => unknown;
  vision?: () => unknown;
}): AiProvider {
  return {
    name: 'gemini',
    async generateTextJson(req) {
      const data = handlers.text ? handlers.text(req.userPrompt) : {};
      return {
        ok: true,
        provider: 'gemini',
        model: 'gemini-3.1-flash-lite',
        data,
        inputTokens: 100,
        outputTokens: 80,
        latencyMs: 12,
        fallbackUsed: false,
      };
    },
    async generateAudioJson() {
      const data = handlers.audio ? handlers.audio() : {};
      return {
        ok: true,
        provider: 'gemini',
        model: 'gemini-3.1-flash-lite',
        data,
        inputTokens: 120,
        outputTokens: 90,
        latencyMs: 15,
        fallbackUsed: false,
      };
    },
    async generateVisionJson() {
      const data = handlers.vision ? handlers.vision() : {};
      return {
        ok: true,
        provider: 'gemini',
        model: 'gemini-3.1-flash-lite',
        data,
        inputTokens: 150,
        outputTokens: 90,
        latencyMs: 18,
        fallbackUsed: false,
      };
    },
  };
}

describe('nutrition/server multi-item meal parsing & enrichment', () => {
  test('parses full Bolivian breakfast audio into 4 distinct enriched items', async () => {
    const userFoods: FoodWithServings[] = [
      {
        id: 'food-custom-coffee',
        owner_id: 'u1',
        external_source: 'custom',
        external_id: null,
        barcode: null,
        name: 'Café con leche deslactosada',
        name_es: 'Café con leche deslactosada',
        brand: '',
        category: 'Bebida',
        kcal_100g: 42,
        protein_100g: 2.5,
        carbs_100g: 4.0,
        fat_100g: 1.8,
        fiber_100g: null,
        sugar_100g: null,
        sodium_mg_100g: null,
        nutriscore: null,
        is_clean: true,
        tags: [],
        raw_meta: {},
        cached_until: null,
        created_at: '2026-12-01T00:00:00Z',
        updated_at: '2026-12-01T00:00:00Z',
        archived_at: null,
        servings: [
          {
            id: 'srv-1',
            owner_id: 'u1',
            food_id: 'food-custom-coffee',
            external_serving_id: null,
            label: '1 taza (250 g)',
            grams: 250,
            is_default: true,
            created_at: '2026-12-01T00:00:00Z',
            updated_at: '2026-12-01T00:00:00Z',
          },
        ],
      },
    ];

    const provider = createStubProvider({
      audio: () => ({
        transcript: 'Desayuné dos panes marraqueta con queso criollo, dos huevos revueltos y una taza de café con leche deslactosada',
        meal_label: 'Desayuno con marraqueta, queso y huevos',
        slot: 'breakfast',
        items: [
          {
            name: 'Pan marraqueta',
            quantity: 2,
            unit: 'unidad',
            est_grams: 140,
            explicit_grams: false,
            search_query_es: 'pan marraqueta',
            search_query_en: 'white bread roll',
            kcal: 350,
            protein_g: 10,
            carbs_g: 70,
            fat_g: 2,
            is_clean: false,
          },
          {
            name: 'Queso criollo boliviano',
            quantity: 2,
            unit: 'tajada',
            est_grams: 80,
            explicit_grams: false,
            search_query_es: 'queso criollo',
            search_query_en: 'fresh white cheese',
            kcal: 220,
            protein_g: 14,
            carbs_g: 2,
            fat_g: 17,
            is_clean: true,
          },
          {
            name: 'Huevo revuelto',
            quantity: 2,
            unit: 'unidad',
            est_grams: 100,
            explicit_grams: false,
            search_query_es: 'huevo revuelto',
            search_query_en: 'scrambled egg',
            kcal: 190,
            protein_g: 13,
            carbs_g: 1,
            fat_g: 14,
            is_clean: true,
          },
          {
            name: 'Café con leche deslactosada',
            quantity: 1,
            unit: 'taza',
            est_grams: 240,
            explicit_grams: false,
            search_query_es: 'cafe con leche deslactosada',
            search_query_en: 'coffee with lactose free milk',
            kcal: 90,
            protein_g: 4,
            carbs_g: 8,
            fat_g: 3,
            is_clean: true,
          },
        ],
        is_clean_meal: false,
        rule_one_third_ok: false,
        confidence: 'high',
        notes: '',
      }),
    });

    const res = await parseMealFromAudio({
      provider,
      audioBytes: new Uint8Array([1, 2, 3, 4]),
      mimeType: 'audio/webm',
      userFoods,
      enableExternal: false,
      enableWebLookup: false,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.draft.slot).toBe('breakfast');
    expect(res.draft.items.length).toBe(4);
    expect(res.draft.transcript).toContain('marraqueta');

    // Marraqueta enriched from common_catalog (2 * 70g = 140g, 272 kcal/100g = 380.8 kcal)
    expect(res.draft.items[0]?.source).toBe('common_catalog');
    expect(res.draft.items[0]?.est_grams).toBe(140);
    expect(res.draft.items[0]?.kcal).toBe(380.8);

    // Coffee enriched from local_db (1 * 250g = 250g, 42 kcal/100g = 105 kcal)
    expect(res.draft.items[3]?.source).toBe('local_db');
    expect(res.draft.items[3]?.est_grams).toBe(250);
    expect(res.draft.items[3]?.kcal).toBe(105);
    expect(res.draft.items[3]?.food_id).toBe('food-custom-coffee');

    // Total equals sum of all items
    const expectedSum = res.draft.items.reduce((acc, i) => acc + i.kcal, 0);
    expect(Math.abs(res.draft.total_kcal - expectedSum)).toBeLessThan(0.2);
  });

  test('falls back to web lookup and filters unsafe URLs, then falls back to ai_estimate', async () => {
    const mockFetch = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes('es.wikipedia.org')) {
        return new Response(
          JSON.stringify({
            query: {
              search: [
                {
                  title: 'Tahini boliviano especial',
                  snippet: 'Tiene 595 kcal, 17 g de proteina, 21 g de carbohidratos y 53 g de grasa por 100 g.',
                },
              ],
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes('html.duckduckgo.com')) {
        return new Response(
          `<a class="result__a" href="javascript:alert(1)">Bad</a><div class="result__snippet">bad</div>`,
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ products: [], foods: [] }), { status: 200 });
    }) as unknown as typeof fetch;

    const provider = createStubProvider({
      text: (prompt) => {
        if (prompt.includes('<web_snippets>')) {
          return {
            matches: [
              {
                index: 0,
                found: true,
                kcal_100g: 595,
                protein_100g: 17,
                carbs_100g: 21,
                fat_100g: 53,
                grams_per_unit: 15,
                is_clean: true,
                source_url: 'javascript:alert(1)',
                source_title: 'Wikipedia',
              },
            ],
          };
        }
        return {};
      },
    });

    const matches = await lookupFoodsOnWeb({
      items: [{ index: 0, name: 'Tahini boliviano especial', queryEs: 'tahini boliviano especial', unit: 'cucharada' }],
      provider,
      fetchImpl: mockFetch,
    });

    const hit = matches.get(0);
    expect(Boolean(hit)).toBe(true);
    expect(hit?.kcal_100g).toBe(595);
    // Unsafe URL rejected; falls back to verified https Wikipedia URL from collected snippets
    expect(hit?.source_url?.startsWith('https://es.wikipedia.org/')).toBe(true);

    // Test explicit_grams preserved + ai_estimate fallback when web returns nothing
    const emptyFetch = (async () => new Response('', { status: 404 })) as unknown as typeof fetch;
    const fallbackProvider = createStubProvider({
      text: () => ({
        transcript: '120 g de salsa especial casera',
        meal_label: 'Salsa casera',
        slot: 'lunch',
        items: [
          {
            name: 'Salsa especial inventada xyz',
            quantity: 1,
            unit: 'g',
            est_grams: 120,
            explicit_grams: true,
            kcal: 180,
            protein_g: 4,
            carbs_g: 12,
            fat_g: 13,
          },
        ],
        is_clean_meal: true,
        rule_one_third_ok: false,
        confidence: 'medium',
        notes: '',
      }),
    });

    const fallbackRes = await parseMealFromText({
      provider: fallbackProvider,
      text: '120 g de salsa especial casera',
      fetchImpl: emptyFetch,
      enableExternal: false,
      enableWebLookup: true,
    });

    expect(fallbackRes.ok).toBe(true);
    if (!fallbackRes.ok) return;
    expect(fallbackRes.draft.items[0]?.source).toBe('ai_estimate');
    expect(fallbackRes.draft.items[0]?.est_grams).toBe(120);
    expect(fallbackRes.draft.items[0]?.kcal).toBe(180);
  });

  test('rescale helpers recalculate macros accurately by quantity and grams', () => {
    const base = {
      name: 'Pan marraqueta',
      quantity: 2,
      unit: 'unidad',
      est_grams: 140,
      grams_per_unit: 70,
      kcal: 380.8,
      protein_g: 12.3,
      carbs_g: 77.3,
      fat_g: 2.0,
      per_100g: { kcal: 272, protein_g: 8.8, carbs_g: 55.2, fat_g: 1.4 },
    };

    const oneUnit = rescaleMealItemByQuantity(base, 1);
    expect(oneUnit.est_grams).toBe(70);
    expect(oneUnit.kcal).toBe(190.4);
    expect(oneUnit.protein_g).toBe(6.2);

    const customGrams = rescaleMealItemByGrams(base, 100);
    expect(customGrams.kcal).toBe(272);
    expect(customGrams.protein_g).toBe(8.8);
  });

  test('parseMealPhotoBuffer shares enrichment pipeline with common catalog', async () => {
    const provider = createStubProvider({
      vision: () => ({
        meal_label: 'Desayuno rápido',
        slot: 'breakfast',
        items: [
          {
            name: 'Pan marraqueta',
            quantity: 1,
            unit: 'unidad',
            est_grams: 70,
            kcal: 180,
            protein_g: 5,
            carbs_g: 35,
            fat_g: 1,
          },
        ],
        is_clean_meal: false,
        rule_one_third_ok: false,
        confidence: 'medium',
        notes: 'Foto',
      }),
    });

    const res = await parseMealPhotoBuffer({
      provider,
      imageBytes: new Uint8Array([0xff, 0xd8, 0xff]),
      mimeType: 'image/jpeg',
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.draft.items[0]?.source).toBe('common_catalog');
    expect(res.draft.items[0]?.kcal).toBe(190.4);
  });

  test('sanitizes ml quantities > 100 and enriches user exact Bolivian breakfast from common catalog', async () => {
    const provider = createStubProvider({
      text: () => [
        {
          transcript: '2 vasos de 560 ml con api morado, 2 marraquetas, 1 sandwich de huevo',
          meal_label: 'Desayuno boliviano',
          slot: 'desayuno',
          items: [
            {
              name: 'Api morado',
              quantity: 1120,
              unit: 'ml',
              portion_label: '2 vasos de 560 ml',
              est_grams: 1120,
              explicit_grams: false,
              search_query_es: 'api morado',
              kcal: 1008,
              protein_g: 4.5,
              carbs_g: 246.4,
              fat_g: 1.1,
              is_clean: false,
            },
            {
              name: 'Pan marraqueta',
              quantity: 2,
              unit: 'unidad',
              est_grams: 140,
              explicit_grams: false,
              search_query_es: 'pan marraqueta',
              kcal: 381,
              protein_g: 12.3,
              carbs_g: 77.3,
              fat_g: 2,
              is_clean: false,
            },
            {
              name: 'Sandwich de huevo',
              quantity: 1,
              unit: 'unidad',
              est_grams: 120,
              explicit_grams: false,
              search_query_es: 'sandwich de huevo',
              kcal: 280,
              protein_g: 12,
              carbs_g: 28,
              fat_g: 14,
              is_clean: false,
            },
          ],
          is_clean_meal: false,
          rule_one_third_ok: null,
          confidence: 'alta',
          notes: null,
        },
      ],
    });

    const res = await parseMealFromText({
      provider,
      text: '2 vasos de 560 ml con api morado, 2 marraquetas, 1 sandwich de huevo',
      enableExternal: false,
      enableWebLookup: false,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.draft.slot).toBe('breakfast');
    expect(res.draft.items.length).toBe(3);

    // Api morado preserves explicit 1120 ml/g with 1:1 grams_per_unit
    expect(res.draft.items[0]?.source).toBe('common_catalog');
    expect(res.draft.items[0]?.est_grams).toBe(1120);
    expect(res.draft.items[0]?.grams_per_unit).toBe(1);

    // Marraqueta and Sándwich de huevo both hit common_catalog
    expect(res.draft.items[1]?.source).toBe('common_catalog');
    expect(res.draft.items[1]?.est_grams).toBe(140);
    expect(res.draft.items[2]?.source).toBe('common_catalog');
    expect(res.draft.items[2]?.est_grams).toBe(140);
  });
});
