import { z } from 'zod';

const LOCAL_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const MEAL_SLOTS = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
export const FOOD_SOURCES = ['usda', 'openfoodfacts', 'fatsecret', 'custom'] as const;
export const MEAL_ENTRY_MODES = ['quick_clean', 'detailed', 'photo_vision'] as const;
export const NUTRISCORE_VALUES = ['a', 'b', 'c', 'd', 'e'] as const;

export const dietPlanRulesSchema = z.object({
  clean_meals_target: z.number().int().min(1).max(8).default(3),
  rule_one_third: z.boolean().default(true),
  avoid_pastries: z.boolean().default(true),
  avoid_fast_food: z.boolean().default(true),
});

export const dietPlanSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1, 'El nombre es obligatorio').max(140),
  kcal_target: z.number().int().min(500).max(10000),
  protein_g: z.number().finite().min(0).max(1000),
  carbs_g: z.number().finite().min(0).max(2000),
  fat_g: z.number().finite().min(0).max(500),
  fiber_g: z.number().finite().min(0).max(200),
  water_ml_target: z.number().int().min(500).max(10000),
  rules: dietPlanRulesSchema,
});

export type DietPlanInput = z.infer<typeof dietPlanSchema>;

export const foodServingSchema = z.object({
  external_serving_id: z.string().trim().max(100).nullable().default(null),
  label: z.string().trim().min(1, 'Etiqueta de porción requerida').max(120),
  grams: z.number().finite().gt(0, 'Los gramos deben ser > 0').lte(10000),
  is_default: z.boolean().default(false),
});

export const foodSchema = z.object({
  id: z.uuid().optional(),
  external_source: z.enum(FOOD_SOURCES).default('custom'),
  external_id: z.string().trim().max(120).nullable().default(null),
  barcode: z.string().trim().max(32).nullable().default(null),
  name: z.string().trim().min(1, 'El nombre es obligatorio').max(200),
  name_es: z.string().trim().max(200).default(''),
  brand: z.string().trim().max(140).default(''),
  category: z.string().trim().max(100).default(''),
  kcal_100g: z.number().finite().min(0).max(1200),
  protein_100g: z.number().finite().min(0).max(100),
  carbs_100g: z.number().finite().min(0).max(100),
  fat_100g: z.number().finite().min(0).max(100),
  fiber_100g: z.number().finite().min(0).max(100).nullable().default(null),
  sugar_100g: z.number().finite().min(0).max(100).nullable().default(null),
  sodium_mg_100g: z.number().finite().min(0).max(100000).nullable().default(null),
  nutriscore: z.enum(NUTRISCORE_VALUES).nullable().default(null),
  is_clean: z.boolean().default(true),
  servings: z.array(foodServingSchema).max(20).default([]),
});

export type FoodInput = z.infer<typeof foodSchema>;

export const recipeIngredientInputSchema = z.object({
  food_id: z.uuid('Selecciona un alimento'),
  serving_id: z.uuid().nullable().default(null),
  quantity: z.number().finite().gt(0).lte(1000).default(1),
  grams: z.number().finite().gt(0, 'Los gramos deben ser > 0').lte(50000),
  note: z.string().trim().max(200).default(''),
});

export const recipeSchema = z.object({
  id: z.uuid().optional(),
  title: z.string().trim().min(1, 'El título es obligatorio').max(200),
  instructions_md: z.string().trim().max(10000).default(''),
  servings: z.number().finite().gt(0).lte(100).default(1),
  prep_min: z.number().int().min(0).max(1440).nullable().default(null),
  meal_slot: z.enum(MEAL_SLOTS).default('lunch'),
  is_clean: z.boolean().default(true),
  tags: z.array(z.string().trim().min(1).max(32)).max(12).default([]),
  ingredients: z.array(recipeIngredientInputSchema).max(40).default([]),
});

export type RecipeInput = z.infer<typeof recipeSchema>;

export const mealPlanEntrySchema = z.object({
  id: z.uuid().optional(),
  local_date: z.string().regex(LOCAL_DATE_REGEX, 'Fecha inválida'),
  slot: z.enum(MEAL_SLOTS),
  recipe_id: z.uuid().nullable().default(null),
  food_id: z.uuid().nullable().default(null),
  label: z.string().trim().max(200).default(''),
  servings: z.number().finite().gt(0).lte(50).default(1),
  notes: z.string().trim().max(500).default(''),
});

export type MealPlanEntryInput = z.infer<typeof mealPlanEntrySchema>;

export const mealLogSchema = z.object({
  id: z.uuid().optional(),
  local_date: z.string().regex(LOCAL_DATE_REGEX, 'Fecha inválida'),
  slot: z.enum(MEAL_SLOTS),
  entry_mode: z.enum(MEAL_ENTRY_MODES).default('quick_clean'),
  label: z.string().trim().min(1, 'Escribe un nombre para la comida').max(200),
  recipe_id: z.uuid().nullable().default(null),
  food_id: z.uuid().nullable().default(null),
  serving_id: z.uuid().nullable().default(null),
  quantity: z.number().finite().gt(0).lte(100).default(1),
  grams: z.number().finite().gt(0).lte(20000).nullable().default(null),
  kcal: z.number().finite().min(0).lte(20000).nullable().default(null),
  protein_g: z.number().finite().min(0).lte(2000).nullable().default(null),
  carbs_g: z.number().finite().min(0).lte(2000).nullable().default(null),
  fat_g: z.number().finite().min(0).lte(2000).nullable().default(null),
  is_clean_meal: z.boolean().default(true),
  rule_one_third_ok: z.boolean().default(true),
  ai_items: z.array(z.record(z.string(), z.unknown())).max(30).default([]),
  notes: z.string().trim().max(1000).default(''),
});

export type MealLogInput = z.infer<typeof mealLogSchema>;

export const foodSwapSchema = z
  .object({
    food_id: z.uuid('Selecciona el alimento a evitar'),
    alternative_food_id: z.uuid('Selecciona la alternativa'),
    reason: z.string().trim().max(300).default(''),
  })
  .refine((data) => data.food_id !== data.alternative_food_id, {
    path: ['alternative_food_id'],
    message: 'El alimento y su alternativa deben ser distintos.',
  });

export type FoodSwapInput = z.infer<typeof foodSwapSchema>;

export const waterLogSchema = z.object({
  local_date: z.string().regex(LOCAL_DATE_REGEX, 'Fecha inválida'),
  amount_ml: z.number().int().min(50).max(5000),
});

export const barcodeParamSchema = z
  .string()
  .trim()
  .regex(/^\d{8,14}$/, 'El código de barras debe tener entre 8 y 14 dígitos.');

export const foodSearchQuerySchema = z.object({
  q: z.string().trim().min(2, 'Escribe al menos 2 caracteres').max(80),
  source: z.enum(['all', 'local', 'usda', 'openfoodfacts']).default('all'),
});

export const MEAL_ITEM_SOURCES = [
  'local_db',
  'common_catalog',
  'usda',
  'openfoodfacts',
  'web_search',
  'ai_estimate',
] as const;

export const parseMealTextRequestSchema = z.object({
  text: z.string().trim().min(2, 'Describe al menos un alimento.').max(1500),
  slot: z.enum(MEAL_SLOTS).optional(),
});

export const mealPhotoItemRawSchema = z.object({
  name: z.string().trim().min(1).max(160),
  est_grams: z.coerce.number().finite().min(1).max(5000),
  kcal: z.coerce.number().finite().min(0).max(5000),
  protein_g: z.coerce.number().finite().min(0).max(400),
  carbs_g: z.coerce.number().finite().min(0).max(600),
  fat_g: z.coerce.number().finite().min(0).max(400),
  quantity: z.coerce.number().finite().gt(0).max(10000).optional(),
  unit: z.string().trim().max(40).optional(),
  portion_label: z.string().trim().max(120).optional(),
  search_query_es: z.string().trim().max(120).optional(),
  search_query_en: z.string().trim().max(120).optional(),
  explicit_grams: z.boolean().optional(),
  is_clean: z.boolean().optional(),
});

export const mealAiParsedItemRawSchema = mealPhotoItemRawSchema;

export const mealPhotoAiRawSchema = z.object({
  meal_label: z.string().trim().min(1).max(160).default('Plato analizado'),
  slot: z.enum(MEAL_SLOTS).optional(),
  transcript: z.string().trim().max(2000).optional(),
  items: z.array(mealPhotoItemRawSchema).min(1).max(20),
  is_clean_meal: z.boolean().default(true),
  rule_one_third_ok: z.boolean().default(true),
  confidence: z.enum(['low', 'medium', 'high']).default('medium'),
  notes: z.string().trim().max(400).default(''),
});

export const mealAiRawSchema = mealPhotoAiRawSchema;

const SPANISH_SLOT_MAP: Record<string, (typeof MEAL_SLOTS)[number]> = {
  breakfast: 'breakfast',
  desayuno: 'breakfast',
  lunch: 'lunch',
  almuerzo: 'lunch',
  comida: 'lunch',
  dinner: 'dinner',
  cena: 'dinner',
  snack: 'snack',
  merienda: 'snack',
  colacion: 'snack',
  'colación': 'snack',
  'oncedía': 'snack',
};

const GRAM_OR_ML_UNITS = new Set(['g', 'gr', 'gramo', 'gramos', 'ml', 'cc']);

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === 'number' ? val : Number.parseFloat(String(val ?? ''));
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function cleanOptionalStr(val: unknown, maxLen: number): string | undefined {
  if (val === null || val === undefined) return undefined;
  const s = String(val).trim();
  if (!s || s === 'null') return undefined;
  return s.slice(0, maxLen);
}

/**
 * Normalizes minor Gemini output quirks (array wrapper, null strings, Spanish slot labels,
 * quantity in ml/g > 100, slightly out-of-range numbers) before strict Zod validation.
 */
export function sanitizeRawMealPayload(raw: unknown): unknown {
  let root: unknown = raw;
  if (Array.isArray(root) && root.length > 0 && root[0] && typeof root[0] === 'object') {
    root = root[0];
  }
  if (!root || typeof root !== 'object') return root;
  let obj = root as Record<string, unknown>;
  if (!Array.isArray(obj.items) && obj.draft && typeof obj.draft === 'object') {
    const inner = obj.draft as Record<string, unknown>;
    obj = {
      ...inner,
      transcript: obj.transcript ?? inner.transcript,
      confidence: obj.confidence ?? inner.confidence,
    };
  }

  const rawSlot = typeof obj.slot === 'string' ? obj.slot.trim().toLowerCase() : '';
  const slot = SPANISH_SLOT_MAP[rawSlot];

  const rawConf = typeof obj.confidence === 'string' ? obj.confidence.trim().toLowerCase() : '';
  const confidence =
    rawConf === 'high' || rawConf === 'alta'
      ? 'high'
      : rawConf === 'low' || rawConf === 'baja'
        ? 'low'
        : 'medium';

  const rawItems = Array.isArray(obj.items) ? obj.items : [];
  const sanitizedItems = rawItems
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
    .slice(0, 20)
    .map((item) => {
      const unit = cleanOptionalStr(item.unit, 40) ?? 'porción';
      const unitNorm = unit.toLowerCase();
      const isGramOrMl = GRAM_OR_ML_UNITS.has(unitNorm);
      const rawQty = item.quantity !== undefined && item.quantity !== null
        ? clampNum(item.quantity, 0.01, 10000, 1)
        : 1;
      let estGrams = clampNum(item.est_grams, 1, 5000, 100);
      let explicitGrams = typeof item.explicit_grams === 'boolean' ? item.explicit_grams : undefined;

      if (isGramOrMl && rawQty > 1) {
        explicitGrams = true;
        estGrams = Math.min(5000, Math.max(estGrams, rawQty));
      }

      return {
        name: cleanOptionalStr(item.name, 160) ?? 'Alimento',
        est_grams: estGrams,
        kcal: clampNum(item.kcal, 0, 5000, 0),
        protein_g: clampNum(item.protein_g, 0, 400, 0),
        carbs_g: clampNum(item.carbs_g, 0, 600, 0),
        fat_g: clampNum(item.fat_g, 0, 400, 0),
        quantity: rawQty,
        unit,
        portion_label: cleanOptionalStr(item.portion_label, 120),
        search_query_es: cleanOptionalStr(item.search_query_es, 120),
        search_query_en: cleanOptionalStr(item.search_query_en, 120),
        explicit_grams: explicitGrams,
        is_clean: typeof item.is_clean === 'boolean' ? item.is_clean : undefined,
      };
    });

  const fallbackMealLabel =
    cleanOptionalStr(obj.meal_label, 160) ??
    cleanOptionalStr(obj.label, 160) ??
    sanitizedItems[0]?.name ??
    'Comida analizada';

  return {
    meal_label: fallbackMealLabel,
    ...(slot ? { slot } : {}),
    transcript: cleanOptionalStr(obj.transcript, 2000) ?? '',
    items: sanitizedItems,
    is_clean_meal: typeof obj.is_clean_meal === 'boolean' ? obj.is_clean_meal : true,
    rule_one_third_ok: typeof obj.rule_one_third_ok === 'boolean' ? obj.rule_one_third_ok : false,
    confidence,
    notes: cleanOptionalStr(obj.notes, 400) ?? '',
  };
}
