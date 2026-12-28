import type {
  DietPlanRow,
  DietPlanRules,
  FoodRow,
  FoodServingRow,
  FoodSource,
  FoodSwapRow,
  MealEntryMode,
  MealLogRow,
  MealPlanEntryRow,
  MealSlot,
  NutriScore,
  RecipeIngredientRow,
  RecipeMacrosViewRow,
  RecipeRow,
  WaterLogRow,
} from '@/shared/types/database';

export type NormalizedServing = {
  external_serving_id: string | null;
  label: string;
  grams: number;
  is_default: boolean;
};

export type NormalizedFoodCandidate = {
  local_id?: string;
  external_source: FoodSource;
  external_id: string | null;
  barcode: string | null;
  name: string;
  name_es: string;
  brand: string;
  category: string;
  kcal_100g: number;
  protein_100g: number;
  carbs_100g: number;
  fat_100g: number;
  fiber_100g: number | null;
  sugar_100g: number | null;
  sodium_mg_100g: number | null;
  nutriscore: NutriScore | null;
  is_clean: boolean;
  cached_until: string | null;
  servings: NormalizedServing[];
};

export type FoodWithServings = FoodRow & {
  servings: FoodServingRow[];
};

export type RecipeIngredientWithFood = RecipeIngredientRow & {
  food_name: string;
  kcal_100g: number;
  protein_100g: number;
  carbs_100g: number;
  fat_100g: number;
};

export type RecipeWithMacros = RecipeRow & {
  macros: RecipeMacrosViewRow | null;
  ingredients: RecipeIngredientWithFood[];
};

export type MealPlanEntryWithMeta = MealPlanEntryRow & {
  display_title: string;
  est_kcal: number | null;
  est_protein_g: number | null;
};

export type FoodSwapWithMeta = FoodSwapRow & {
  food_name: string;
  food_kcal_100g: number;
  food_protein_100g: number;
  alt_name: string;
  alt_kcal_100g: number;
  alt_protein_100g: number;
  alt_is_clean: boolean;
};

export type NutritionTodayTotals = {
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  clean_meals_count: number;
  total_meals_count: number;
  rule_one_third_ok_count: number;
  water_ml: number;
};

export type NutritionDailyPoint = {
  local_date: string;
  kcal: number;
  protein_g: number;
  clean_meals: number;
  water_ml: number;
};

export type NutritionWeeklyCleanPoint = {
  week_start: string;
  clean_days: number;
};

export type NutritionOverviewPayload = {
  reference_date: string;
  week_start: string;
  week_end: string;
  diet_plan: DietPlanRow | null;
  today_meals: MealLogRow[];
  today_totals: NutritionTodayTotals;
  daily_series_14d: NutritionDailyPoint[];
  weekly_clean_days: NutritionWeeklyCleanPoint[];
  clean_streak: {
    current_streak: number;
    best_streak: number;
  };
  foods: FoodWithServings[];
  recipes: RecipeWithMacros[];
  meal_plan_week: MealPlanEntryWithMeta[];
  food_swaps: FoodSwapWithMeta[];
};

export type MealItemSource =
  | 'local_db'
  | 'common_catalog'
  | 'usda'
  | 'openfoodfacts'
  | 'web_search'
  | 'ai_estimate';

export type MealItemPer100g = {
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
};

export type MealPhotoItem = {
  name: string;
  est_grams: number;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  quantity?: number;
  unit?: string;
  portion_label?: string;
  per_100g?: MealItemPer100g;
  grams_per_unit?: number | null;
  source?: MealItemSource;
  source_label?: string;
  source_url?: string | null;
  food_id?: string | null;
  is_clean?: boolean;
};

export type MealPhotoDraft = {
  meal_label: string;
  slot?: MealSlot;
  transcript?: string;
  items: MealPhotoItem[];
  total_kcal: number;
  total_protein_g: number;
  total_carbs_g: number;
  total_fat_g: number;
  is_clean_meal: boolean;
  rule_one_third_ok: boolean;
  confidence: 'low' | 'medium' | 'high';
  notes: string;
  sources_used?: MealItemSource[];
};

export type MacroTotals = {
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
};

export type {
  DietPlanRow,
  DietPlanRules,
  FoodRow,
  FoodServingRow,
  FoodSource,
  FoodSwapRow,
  MealEntryMode,
  MealLogRow,
  MealPlanEntryRow,
  MealSlot,
  NutriScore,
  RecipeIngredientRow,
  RecipeMacrosViewRow,
  RecipeRow,
  WaterLogRow,
};
