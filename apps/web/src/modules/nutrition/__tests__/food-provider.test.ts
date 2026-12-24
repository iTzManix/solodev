import { describe, expect, test } from 'bun:test';
import type { AiProvider } from '@/modules/ai';
import {
  OpenFoodFactsProvider,
  UsdaProvider,
} from '@/modules/nutrition/server/food-provider';
import { parseMealPhotoBuffer } from '@/modules/nutrition/server/parse-meal-photo';

describe('nutrition/server providers & vision parser', () => {
  test('UsdaProvider prioritizes Foundation/SR Legacy and normalizes nutrients & servings', async () => {
    const mockFetch = (async () =>
      new Response(
        JSON.stringify({
          foods: [
            {
              fdcId: 1001,
              description: 'Chicken nugget branded',
              dataType: 'Branded',
              brandOwner: 'FastCo',
              foodNutrients: [{ nutrientId: 1008, value: 300 }],
            },
            {
              fdcId: 2002,
              description: 'Chicken, breast, raw',
              dataType: 'Foundation',
              foodNutrients: [
                { nutrientId: 1008, value: 120 },
                { nutrientId: 1003, value: 22.5 },
                { nutrientId: 1005, value: 0 },
                { nutrientId: 1004, value: 2.6 },
              ],
              foodMeasures: [{ disseminationText: '1 piece', gramWeight: 174 }],
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )) as unknown as typeof fetch;

    const provider = new UsdaProvider({ apiKey: 'TEST_KEY_123', fetchImpl: mockFetch });
    const results = await provider.search('chicken', 5);

    expect(results.length).toBe(2);
    expect(results[0]?.external_id).toBe('2002');
    expect(results[0]?.is_clean).toBe(true);
    expect(results[0]?.cached_until).toBeNull();
    expect(results[0]?.protein_100g).toBe(22.5);
    expect(results[0]?.servings[0]?.grams).toBe(174);
  });

  test('OpenFoodFactsProvider normalizes search and barcode product', async () => {
    const mockFetch = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes('/api/v2/product/')) {
        return new Response(
          JSON.stringify({
            status: 1,
            product: {
              code: '7771234567890',
              product_name_es: 'Yogurt Griego Natural',
              brands: 'PIL, Bolivia',
              nutriscore_grade: 'a',
              serving_quantity: 170,
              serving_size: '1 vaso',
              nutriments: {
                'energy-kcal_100g': 95,
                proteins_100g: 9.2,
                carbohydrates_100g: 3.8,
                fat_100g: 4.5,
                sodium_100g: 0.05,
              },
            },
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ products: [] }), { status: 200 });
    }) as unknown as typeof fetch;

    const provider = new OpenFoodFactsProvider({ fetchImpl: mockFetch });
    const product = await provider.getByBarcode('7771234567890');

    expect(product).not.toBeNull();
    expect(product?.name).toBe('Yogurt Griego Natural');
    expect(product?.brand).toBe('PIL');
    expect(product?.nutriscore).toBe('a');
    expect(product?.is_clean).toBe(true);
    expect(product?.sodium_mg_100g).toBe(50);
    expect(product?.cached_until).toBeNull();
  });

  test('parseMealPhotoBuffer returns normalized draft and rejects invalid schema', async () => {
    const okProvider: AiProvider = {
      name: 'gemini',
      async generateVisionJson() {
        return {
          ok: true,
          provider: 'gemini',
          model: 'gemini-helium',
          data: {
            meal_label: 'Almuerzo limpio',
            items: [
              { name: 'Pollo', est_grams: 150, kcal: 248, protein_g: 46.5, carbs_g: 0, fat_g: 5.4 },
              { name: 'Arroz', est_grams: 160, kcal: 208, protein_g: 4.3, carbs_g: 45, fat_g: 0.5 },
            ],
            is_clean_meal: true,
            rule_one_third_ok: true,
            confidence: 'medium',
            notes: 'Estimado',
          },
          inputTokens: 100,
          outputTokens: 80,
          latencyMs: 500,
          fallbackUsed: false,
        };
      },
      async generateTextJson() {
        throw new Error('unused');
      },
      async generateAudioJson() {
        throw new Error('unused');
      },
    };

    const okRes = await parseMealPhotoBuffer({
      provider: okProvider,
      imageBytes: new Uint8Array([0xff, 0xd8, 0xff]),
      mimeType: 'image/jpeg',
      slot: 'lunch',
    });
    expect(okRes.ok).toBe(true);
    if (okRes.ok) {
      expect(okRes.draft.total_kcal).toBe(456);
      expect(okRes.draft.total_protein_g).toBe(50.8);
    }

    const badProvider: AiProvider = {
      name: 'gemini',
      async generateVisionJson() {
        return {
          ok: true,
          provider: 'gemini',
          model: 'gemini-helium',
          data: { bad: true },
          inputTokens: 50,
          outputTokens: 10,
          latencyMs: 200,
          fallbackUsed: false,
        };
      },
      async generateTextJson() {
        throw new Error('unused');
      },
      async generateAudioJson() {
        throw new Error('unused');
      },
    };

    const badRes = await parseMealPhotoBuffer({
      provider: badProvider,
      imageBytes: new Uint8Array([0xff, 0xd8, 0xff]),
      mimeType: 'image/jpeg',
    });
    expect(badRes.ok).toBe(false);
    if (!badRes.ok) {
      expect(badRes.failure.code).toBe('AI_INVALID_JSON');
    }
  });
});
