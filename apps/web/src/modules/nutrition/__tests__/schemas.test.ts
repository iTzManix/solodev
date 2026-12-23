import { describe, expect, test } from 'bun:test';
import {
  barcodeParamSchema,
  dietPlanSchema,
  foodSchema,
  foodSwapSchema,
  mealLogSchema,
  mealPhotoAiRawSchema,
  recipeSchema,
} from '@/modules/nutrition/schemas';

const UUID_A = '11111111-1111-4111-8111-111111111111';
const UUID_B = '22222222-2222-4222-8222-222222222222';

describe('nutrition/schemas', () => {
  test('dietPlanSchema validates targets and rules', () => {
    expect(
      dietPlanSchema.safeParse({
        name: 'Plan 60 Días',
        kcal_target: 2200,
        protein_g: 150,
        carbs_g: 230,
        fat_g: 70,
        fiber_g: 30,
        water_ml_target: 3000,
        rules: {
          clean_meals_target: 3,
          rule_one_third: true,
          avoid_pastries: true,
          avoid_fast_food: true,
        },
      }).success,
    ).toBe(true);

    expect(
      dietPlanSchema.safeParse({
        name: 'Bajo',
        kcal_target: 200,
        protein_g: 100,
        carbs_g: 100,
        fat_g: 40,
        fiber_g: 20,
        water_ml_target: 2000,
        rules: {
          clean_meals_target: 3,
          rule_one_third: true,
          avoid_pastries: true,
          avoid_fast_food: true,
        },
      }).success,
    ).toBe(false);
  });

  test('foodSchema and foodSwapSchema enforce valid bounds and distinct foods', () => {
    expect(
      foodSchema.safeParse({
        name: 'Pechuga de pollo',
        kcal_100g: 165,
        protein_100g: 31,
        carbs_100g: 0,
        fat_100g: 3.6,
      }).success,
    ).toBe(true);

    expect(
      foodSwapSchema.safeParse({
        food_id: UUID_A,
        alternative_food_id: UUID_A,
        reason: 'Igual',
      }).success,
    ).toBe(false);

    expect(
      foodSwapSchema.safeParse({
        food_id: UUID_A,
        alternative_food_id: UUID_B,
        reason: 'Más fibra',
      }).success,
    ).toBe(true);
  });

  test('recipeSchema and mealLogSchema accept clean entries', () => {
    expect(
      recipeSchema.safeParse({
        title: 'Bowl pollo y arroz',
        servings: 2,
        meal_slot: 'lunch',
        ingredients: [{ food_id: UUID_A, grams: 300 }],
      }).success,
    ).toBe(true);

    expect(
      mealLogSchema.safeParse({
        local_date: '2026-12-23',
        slot: 'breakfast',
        entry_mode: 'quick_clean',
        label: 'Desayuno proteico',
        is_clean_meal: true,
        rule_one_third_ok: true,
      }).success,
    ).toBe(true);
  });

  test('barcodeParamSchema validates 8..14 numeric digits only', () => {
    expect(barcodeParamSchema.safeParse('7771234567890').success).toBe(true);
    expect(barcodeParamSchema.safeParse('12345').success).toBe(false);
    expect(barcodeParamSchema.safeParse('77712345ABC9').success).toBe(false);
  });

  test('mealPhotoAiRawSchema validates AI vision draft payload', () => {
    const res = mealPhotoAiRawSchema.safeParse({
      meal_label: 'Almuerzo',
      items: [
        { name: 'Pollo', est_grams: 150, kcal: 248, protein_g: 46.5, carbs_g: 0, fat_g: 5.4 },
      ],
      is_clean_meal: true,
      rule_one_third_ok: true,
      confidence: 'high',
    });
    expect(res.success).toBe(true);

    expect(
      mealPhotoAiRawSchema.safeParse({
        meal_label: 'Vacío',
        items: [],
      }).success,
    ).toBe(false);
  });
});
