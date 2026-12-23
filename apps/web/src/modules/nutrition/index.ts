export { NutritionWorkspace } from '@/modules/nutrition/components/NutritionWorkspace';
export {
  MEAL_SLOT_LABELS,
  QUICK_CLEAN_TEMPLATES,
  WATER_PRESETS_ML,
  computeMacroProgress,
  scaleMacrosByGrams,
  sumMealItemsMacros,
} from '@/modules/nutrition/lib/calculations';
export type {
  DietPlanRow,
  DietPlanRules,
  FoodRow,
  FoodServingRow,
  FoodSwapWithMeta,
  FoodWithServings,
  MealLogRow,
  MealPhotoDraft,
  MealPhotoItem,
  MealSlot,
  NormalizedFoodCandidate,
  NutritionOverviewPayload,
  RecipeWithMacros,
} from '@/modules/nutrition/types';
