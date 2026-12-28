import { describe, expect, test } from 'bun:test';
import {
  COMMON_FOODS,
  findBestCommonFoodMatch,
  normalizeFoodQuery,
  searchCommonFoods,
} from '@/modules/nutrition/lib/common-foods';

describe('nutrition/lib/common-foods', () => {
  test('contains expanded Bolivian breakfast and daily items', () => {
    expect(COMMON_FOODS.length).toBeGreaterThanOrEqual(80);
    const marraqueta = findBestCommonFoodMatch('pan marraqueta');
    expect(marraqueta).not.toBeNull();
    expect(marraqueta?.name).toBe('Pan marraqueta');
    expect(marraqueta?.external_source).toBe('custom');
    expect(marraqueta?.kcal_100g).toBe(272);
    expect(marraqueta?.servings[0]?.grams).toBe(70);
  });

  test('matches accents, aliases, and breakfast accompaniments strictly', () => {
    expect(normalizeFoodQuery('Café con Leche!!')).toBe('cafe con leche');
    expect(findBestCommonFoodMatch('marraqueta')?.name).toBe('Pan marraqueta');
    expect(findBestCommonFoodMatch('sarnita')?.name).toBe('Pan sarnita');
    expect(findBestCommonFoodMatch('café con leche')?.name).toBe('Café con leche');
    expect(findBestCommonFoodMatch('queso criollo')?.name).toBe('Queso criollo boliviano');
    expect(findBestCommonFoodMatch('buñuelo')?.name).toBe('Buñuelo');
    expect(findBestCommonFoodMatch('api morado')?.name).toBe('Api morado');
    expect(findBestCommonFoodMatch('ají de lenteja')?.name).toBe('Ají de lenteja');
    expect(findBestCommonFoodMatch('picante de pollo')?.name).toBe('Picante de pollo');
    // Should NOT falsely match unrelated specialty foods or words inside multi-word aliases
    expect(findBestCommonFoodMatch('pan de semillas ancestrales exoticas')).toBeNull();
    expect(findBestCommonFoodMatch('pollo')).toBeNull();
    expect(findBestCommonFoodMatch('pan')).toBeNull();
  });

  test('searchCommonFoods ranks exact matches first without diacritics', () => {
    const res = searchCommonFoods('saltena');
    expect(res.length).toBeGreaterThanOrEqual(2);
    expect(res[0]?.name.toLowerCase()).toContain('salteña');
  });
});
