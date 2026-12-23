import { describe, expect, test } from 'bun:test';
import {
  computeMacroProgress,
  scaleMacrosByGrams,
  sumMealItemsMacros,
} from '@/modules/nutrition/lib/calculations';

describe('nutrition/lib/calculations', () => {
  test('scaleMacrosByGrams scales per-100g macros cleanly', () => {
    expect(
      scaleMacrosByGrams(
        { kcal_100g: 165, protein_100g: 31, carbs_100g: 0, fat_100g: 3.6 },
        150,
      ),
    ).toEqual({
      kcal: 247.5,
      protein_g: 46.5,
      carbs_g: 0,
      fat_g: 5.4,
    });

    expect(
      scaleMacrosByGrams(
        { kcal_100g: 100, protein_100g: 10, carbs_100g: 10, fat_100g: 2 },
        0,
      ),
    ).toEqual({ kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 });
  });

  test('sumMealItemsMacros aggregates items with rounding', () => {
    expect(
      sumMealItemsMacros([
        { kcal: 247.5, protein_g: 46.5, carbs_g: 0, fat_g: 5.4 },
        { kcal: 208, protein_g: 4.3, carbs_g: 45.1, fat_g: 0.5 },
      ]),
    ).toEqual({
      kcal: 455.5,
      protein_g: 50.8,
      carbs_g: 45.1,
      fat_g: 5.9,
    });
  });

  test('computeMacroProgress classifies ok, close, and over', () => {
    expect(computeMacroProgress(1000, 2000)).toEqual({ pct: 50, status: 'ok' });
    expect(computeMacroProgress(1800, 2000)).toEqual({ pct: 90, status: 'close' });
    expect(computeMacroProgress(2300, 2000)).toEqual({ pct: 100, status: 'over' });
    expect(computeMacroProgress(100, 0)).toEqual({ pct: 0, status: 'ok' });
  });
});
