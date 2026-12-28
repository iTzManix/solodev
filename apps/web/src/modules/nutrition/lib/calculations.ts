import type {
  MacroTotals,
  MealItemPer100g,
  MealItemSource,
  MealPhotoItem,
  MealSlot,
} from '@/modules/nutrition/types';

export const MEAL_ITEM_SOURCE_LABELS: Record<MealItemSource, string> = {
  local_db: 'Tu catálogo',
  common_catalog: 'Catálogo BO',
  usda: 'USDA',
  openfoodfacts: 'OFF',
  web_search: 'Internet',
  ai_estimate: 'Estimación IA',
};

export const MAX_MEAL_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB
export const WATER_PRESETS_ML = [250, 500, 750] as const;

export const MEAL_SLOT_LABELS: Record<MealSlot, string> = {
  breakfast: 'Desayuno',
  lunch: 'Almuerzo',
  dinner: 'Cena',
  snack: 'Snack',
};

export const QUICK_CLEAN_TEMPLATES: Array<{
  id: string;
  slot: MealSlot;
  label: string;
  is_clean_meal: boolean;
  rule_one_third_ok: boolean;
  est_kcal: number;
  est_protein_g: number;
  est_carbs_g: number;
  est_fat_g: number;
}> = [
  {
    id: 'breakfast-protein',
    slot: 'breakfast',
    label: 'Desayuno proteico',
    is_clean_meal: true,
    rule_one_third_ok: true,
    est_kcal: 450,
    est_protein_g: 32,
    est_carbs_g: 38,
    est_fat_g: 18,
  },
  {
    id: 'lunch-clean',
    slot: 'lunch',
    label: 'Almuerzo casero (Regla 1/3)',
    is_clean_meal: true,
    rule_one_third_ok: true,
    est_kcal: 680,
    est_protein_g: 45,
    est_carbs_g: 75,
    est_fat_g: 20,
  },
  {
    id: 'dinner-light',
    slot: 'dinner',
    label: 'Cena limpia ligera',
    is_clean_meal: true,
    rule_one_third_ok: true,
    est_kcal: 520,
    est_protein_g: 38,
    est_carbs_g: 45,
    est_fat_g: 18,
  },
  {
    id: 'snack-fruit-nuts',
    slot: 'snack',
    label: 'Snack saludable (fruta / maní)',
    is_clean_meal: true,
    rule_one_third_ok: true,
    est_kcal: 260,
    est_protein_g: 10,
    est_carbs_g: 28,
    est_fat_g: 14,
  },
];

function roundOne(val: number): number {
  return Math.round(val * 10) / 10;
}

export function scaleMacrosByGrams(
  per100g: {
    kcal_100g: number;
    protein_100g: number;
    carbs_100g: number;
    fat_100g: number;
  },
  grams: number,
): MacroTotals {
  const safeGrams = Number.isFinite(grams) && grams > 0 ? grams : 0;
  const factor = safeGrams / 100;
  return {
    kcal: roundOne(per100g.kcal_100g * factor),
    protein_g: roundOne(per100g.protein_100g * factor),
    carbs_g: roundOne(per100g.carbs_100g * factor),
    fat_g: roundOne(per100g.fat_100g * factor),
  };
}

export function sumMealItemsMacros(items: Array<Pick<MealPhotoItem, 'kcal' | 'protein_g' | 'carbs_g' | 'fat_g'>>): MacroTotals {
  let kcal = 0;
  let protein = 0;
  let carbs = 0;
  let fat = 0;
  for (const item of items) {
    kcal += Number.isFinite(item.kcal) ? item.kcal : 0;
    protein += Number.isFinite(item.protein_g) ? item.protein_g : 0;
    carbs += Number.isFinite(item.carbs_g) ? item.carbs_g : 0;
    fat += Number.isFinite(item.fat_g) ? item.fat_g : 0;
  }
  return {
    kcal: roundOne(kcal),
    protein_g: roundOne(protein),
    carbs_g: roundOne(carbs),
    fat_g: roundOne(fat),
  };
}

export function derivePer100g(item: MealPhotoItem): MealItemPer100g {
  if (item.per_100g) {
    return item.per_100g;
  }
  const grams = Number.isFinite(item.est_grams) && item.est_grams > 0 ? item.est_grams : 100;
  const factor = 100 / grams;
  return {
    kcal: roundOne((Number.isFinite(item.kcal) ? item.kcal : 0) * factor),
    protein_g: roundOne((Number.isFinite(item.protein_g) ? item.protein_g : 0) * factor),
    carbs_g: roundOne((Number.isFinite(item.carbs_g) ? item.carbs_g : 0) * factor),
    fat_g: roundOne((Number.isFinite(item.fat_g) ? item.fat_g : 0) * factor),
  };
}

export function rescaleMealItemByGrams(item: MealPhotoItem, newGrams: number): MealPhotoItem {
  const safeGrams = Number.isFinite(newGrams) && newGrams > 0 ? roundOne(newGrams) : 0;
  const per100 = derivePer100g(item);
  const factor = safeGrams / 100;
  return {
    ...item,
    est_grams: safeGrams,
    per_100g: per100,
    kcal: roundOne(per100.kcal * factor),
    protein_g: roundOne(per100.protein_g * factor),
    carbs_g: roundOne(per100.carbs_g * factor),
    fat_g: roundOne(per100.fat_g * factor),
  };
}

export function rescaleMealItemByQuantity(item: MealPhotoItem, newQuantity: number): MealPhotoItem {
  const safeQty = Number.isFinite(newQuantity) && newQuantity > 0 ? newQuantity : 0;
  const prevQty = Number.isFinite(item.quantity) && (item.quantity ?? 0) > 0 ? (item.quantity as number) : 1;
  const gramsPerUnit =
    item.grams_per_unit && item.grams_per_unit > 0
      ? item.grams_per_unit
      : item.est_grams > 0
        ? item.est_grams / prevQty
        : 100;
  const nextGrams = roundOne(gramsPerUnit * safeQty);
  return {
    ...rescaleMealItemByGrams(item, nextGrams),
    quantity: safeQty,
    grams_per_unit: roundOne(gramsPerUnit),
  };
}

export function computeMacroProgress(
  actual: number,
  target: number,
): { pct: number; status: 'ok' | 'close' | 'over' } {
  if (!Number.isFinite(target) || target <= 0) {
    return { pct: 0, status: 'ok' };
  }
  const safeActual = Number.isFinite(actual) && actual > 0 ? actual : 0;
  const rawPct = (safeActual / target) * 100;
  const pct = Math.round(rawPct);
  if (rawPct > 105) return { pct: Math.min(100, pct), status: 'over' };
  if (rawPct >= 85) return { pct: Math.min(100, pct), status: 'close' };
  return { pct: Math.min(100, pct), status: 'ok' };
}

/**
 * Compresses a meal photo strictly in browser memory (max side 1080px, JPEG 0.84).
 * Never persists the photo anywhere.
 */
export async function compressMealPhotoForUpload(file: File): Promise<Blob> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Formato no soportado. Usa una foto JPG, PNG o WebP.');
  }
  if (file.size === 0 || file.size > MAX_MEAL_PHOTO_BYTES * 2) {
    throw new Error('La foto original es demasiado grande (máximo 10 MB antes de comprimir).');
  }

  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');

  try {
    if (!ctx) {
      throw new Error('No se pudo preparar el lienzo de imagen en el navegador.');
    }

    const maxSide = 1080;
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    canvas.width = width;
    canvas.height = height;
    ctx.drawImage(bitmap, 0, 0, width, height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => {
          if (b) resolve(b);
          else reject(new Error('No se pudo comprimir la imagen.'));
        },
        'image/jpeg',
        0.84,
      );
    });

    if (blob.size > MAX_MEAL_PHOTO_BYTES) {
      throw new Error('La foto comprimida supera 5 MB. Intenta tomarla con menor resolución.');
    }
    return blob;
  } finally {
    bitmap.close();
    canvas.width = 0;
    canvas.height = 0;
  }
}
