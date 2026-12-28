import { getBackendClient } from '@/shared/lib/backend-client';
import { addDays } from '@/shared/lib/date';
import { logger } from '@/shared/lib/logger';
import type {
  DietPlanInput,
  FoodInput,
  FoodSwapInput,
  MealLogInput,
  MealPlanEntryInput,
  RecipeInput,
} from '@/modules/nutrition/schemas';
import type {
  DietPlanRow,
  FoodRow,
  FoodSwapRow,
  MealLogRow,
  MealPlanEntryRow,
  MealPhotoDraft,
  MealSlot,
  NormalizedFoodCandidate,
  NutritionOverviewPayload,
  RecipeRow,
  RecipeWithMacros,
  MealPlanEntryWithMeta,
} from '@/modules/nutrition/types';

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

export async function ensureNutritionBootstrap(): Promise<Result<{ diet_plan: DietPlanRow | null }>> {
  const client = getBackendClient();
  const { data, error } = await client.rpc('ensure_nutrition_bootstrap');
  if (error || !data) {
    logger.error('nutrition.bootstrap.failed', { code: error?.code });
    return { ok: false, error: 'No se pudo inicializar el módulo de Nutrición.' };
  }
  return { ok: true, data: data as { diet_plan: DietPlanRow | null } };
}

export async function fetchNutritionOverview(
  referenceDate: string,
): Promise<Result<NutritionOverviewPayload>> {
  const client = getBackendClient();
  const { data, error } = await client.rpc('nutrition_overview', {
    p_reference_date: referenceDate,
  });
  if (error || !data) {
    logger.error('nutrition.overview.failed', { code: error?.code });
    return { ok: false, error: 'No se pudo cargar el resumen de Nutrición.' };
  }
  return { ok: true, data: data as NutritionOverviewPayload };
}

export async function saveDietPlan(input: DietPlanInput): Promise<Result<DietPlanRow>> {
  const client = getBackendClient();
  if (input.id) {
    const { data, error } = await client
      .from('diet_plans')
      .update({
        name: input.name,
        kcal_target: input.kcal_target,
        protein_g: input.protein_g,
        carbs_g: input.carbs_g,
        fat_g: input.fat_g,
        fiber_g: input.fiber_g,
        water_ml_target: input.water_ml_target,
        rules: input.rules,
      })
      .eq('id', input.id)
      .select('*')
      .single();
    if (error || !data) {
      logger.error('nutrition.plan.update_failed', { code: error?.code });
      return { ok: false, error: 'No se pudo actualizar el plan de dieta.' };
    }
    return { ok: true, data };
  }

  const { data, error } = await client
    .from('diet_plans')
    .insert({
      name: input.name,
      kcal_target: input.kcal_target,
      protein_g: input.protein_g,
      carbs_g: input.carbs_g,
      fat_g: input.fat_g,
      fiber_g: input.fiber_g,
      water_ml_target: input.water_ml_target,
      is_active: true,
      rules: input.rules,
    })
    .select('*')
    .single();

  if (error || !data) {
    logger.error('nutrition.plan.insert_failed', { code: error?.code });
    return { ok: false, error: 'No se pudo crear el plan de dieta.' };
  }
  return { ok: true, data };
}

export async function saveMealLog(input: MealLogInput): Promise<Result<MealLogRow>> {
  const client = getBackendClient();
  const payload = {
    local_date: input.local_date,
    slot: input.slot,
    entry_mode: input.entry_mode,
    label: input.label,
    recipe_id: input.recipe_id,
    food_id: input.food_id,
    serving_id: input.serving_id,
    quantity: input.quantity,
    grams: input.grams,
    kcal: input.kcal,
    protein_g: input.protein_g,
    carbs_g: input.carbs_g,
    fat_g: input.fat_g,
    is_clean_meal: input.is_clean_meal,
    rule_one_third_ok: input.rule_one_third_ok,
    ai_items: input.ai_items,
    notes: input.notes,
  };

  if (input.id) {
    const { data, error } = await client
      .from('meal_logs')
      .update(payload)
      .eq('id', input.id)
      .select('*')
      .single();
    if (error || !data) {
      logger.error('nutrition.meal.update_failed', { code: error?.code });
      return { ok: false, error: 'No se pudo actualizar la comida.' };
    }
    return { ok: true, data };
  }

  const { data, error } = await client
    .from('meal_logs')
    .insert({ ...payload, eaten_at: new Date().toISOString() })
    .select('*')
    .single();

  if (error || !data) {
    logger.error('nutrition.meal.insert_failed', { code: error?.code });
    return { ok: false, error: 'No se pudo registrar la comida.' };
  }
  return { ok: true, data };
}

export async function deleteMealLog(id: string): Promise<Result<boolean>> {
  const client = getBackendClient();
  const { error } = await client.from('meal_logs').delete().eq('id', id);
  if (error) {
    logger.error('nutrition.meal.delete_failed', { code: error.code });
    return { ok: false, error: 'No se pudo eliminar la comida.' };
  }
  return { ok: true, data: true };
}

export async function listRecentMealLogs(limit = 25): Promise<Result<MealLogRow[]>> {
  const client = getBackendClient();
  const { data, error } = await client
    .from('meal_logs')
    .select('*')
    .order('local_date', { ascending: false })
    .order('eaten_at', { ascending: false })
    .limit(limit);
  if (error || !data) {
    logger.error('nutrition.meals.recent_failed', { code: error?.code });
    return { ok: false, error: 'No se pudo cargar el historial de comidas.' };
  }
  return { ok: true, data };
}

export async function repeatYesterdayMeals(todayLocalDate: string): Promise<Result<number>> {
  const client = getBackendClient();
  const yesterday = addDays(todayLocalDate, -1);
  const { data, error } = await client
    .from('meal_logs')
    .select('*')
    .eq('local_date', yesterday)
    .order('eaten_at', { ascending: true });

  if (error) {
    logger.error('nutrition.repeat_yesterday.read_failed', { code: error.code });
    return { ok: false, error: 'No se pudieron leer las comidas de ayer.' };
  }
  if (!data || data.length === 0) {
    return { ok: false, error: 'No registraste comidas ayer.' };
  }

  const inserts = data.map((row) => ({
    local_date: todayLocalDate,
    eaten_at: new Date().toISOString(),
    slot: row.slot,
    entry_mode: row.entry_mode,
    label: row.label,
    recipe_id: row.recipe_id,
    food_id: row.food_id,
    serving_id: row.serving_id,
    quantity: row.quantity,
    grams: row.grams,
    kcal: row.kcal,
    protein_g: row.protein_g,
    carbs_g: row.carbs_g,
    fat_g: row.fat_g,
    is_clean_meal: row.is_clean_meal,
    rule_one_third_ok: row.rule_one_third_ok,
    ai_items: row.ai_items,
    notes: row.notes,
  }));

  const insertRes = await client.from('meal_logs').insert(inserts);
  if (insertRes.error) {
    logger.error('nutrition.repeat_yesterday.insert_failed', { code: insertRes.error.code });
    return { ok: false, error: 'No se pudieron copiar las comidas de ayer.' };
  }
  return { ok: true, data: inserts.length };
}

export async function logWater(localDate: string, amountMl: number): Promise<Result<boolean>> {
  const client = getBackendClient();
  const { error } = await client.from('water_logs').insert({
    local_date: localDate,
    amount_ml: amountMl,
    logged_at: new Date().toISOString(),
  });
  if (error) {
    logger.error('nutrition.water.insert_failed', { code: error.code });
    return { ok: false, error: 'No se pudo registrar el agua.' };
  }
  return { ok: true, data: true };
}

export async function resetTodayWater(localDate: string): Promise<Result<boolean>> {
  const client = getBackendClient();
  const { error } = await client.from('water_logs').delete().eq('local_date', localDate);
  if (error) {
    logger.error('nutrition.water.reset_failed', { code: error.code });
    return { ok: false, error: 'No se pudo reiniciar el agua de hoy.' };
  }
  return { ok: true, data: true };
}

export async function searchFoodsApi(
  query: string,
  source: 'all' | 'local' | 'usda' | 'openfoodfacts' = 'all',
): Promise<
  Result<{
    results: NormalizedFoodCandidate[];
    meta: {
      localCount: number;
      offCount: number;
      usdaCount: number;
      usdaUsingDemoKey: boolean;
      warnings: string[];
    };
  }>
> {
  const params = new URLSearchParams({ q: query, source });
  const res = await fetch(`/api/nutrition/search?${params.toString()}`, {
    method: 'GET',
    cache: 'no-store',
  });
  const body = (await res.json().catch(() => null)) as {
    results?: NormalizedFoodCandidate[];
    meta?: {
      localCount: number;
      offCount: number;
      usdaCount: number;
      usdaUsingDemoKey: boolean;
      warnings: string[];
    };
    error?: { message?: string };
  } | null;

  if (!res.ok || !body?.results || !body.meta) {
    return { ok: false, error: body?.error?.message ?? 'Error al buscar alimentos.' };
  }
  return { ok: true, data: { results: body.results, meta: body.meta } };
}

export async function lookupBarcodeApi(
  barcode: string,
): Promise<Result<{ product: NormalizedFoodCandidate; source: 'local' | 'openfoodfacts' }>> {
  const res = await fetch(`/api/nutrition/barcode/${encodeURIComponent(barcode.trim())}`, {
    method: 'GET',
    cache: 'no-store',
  });
  const body = (await res.json().catch(() => null)) as {
    product?: NormalizedFoodCandidate;
    source?: 'local' | 'openfoodfacts';
    error?: { message?: string };
  } | null;

  if (!res.ok || !body?.product) {
    return { ok: false, error: body?.error?.message ?? 'No se encontró el código de barras.' };
  }
  return { ok: true, data: { product: body.product, source: body.source ?? 'openfoodfacts' } };
}

export async function parseMealPhotoApi(
  photoBlob: Blob,
  slot: MealSlot,
): Promise<Result<{ draft: MealPhotoDraft; meta: { model: string; fallbackUsed: boolean } }>> {
  const form = new FormData();
  form.append('photo', photoBlob, 'meal.jpg');
  form.append('slot', slot);

  const res = await fetch('/api/nutrition/parse-meal-photo', {
    method: 'POST',
    body: form,
  });
  const body = (await res.json().catch(() => null)) as {
    draft?: MealPhotoDraft;
    meta?: { model: string; fallbackUsed: boolean };
    error?: { message?: string };
  } | null;

  if (!res.ok || !body?.draft) {
    return { ok: false, error: body?.error?.message ?? 'No se pudo analizar la foto del plato.' };
  }
  return {
    ok: true,
    data: {
      draft: body.draft,
      meta: body.meta ?? { model: 'ai', fallbackUsed: false },
    },
  };
}

export async function parseMealAudioApi(
  audioBlob: Blob,
  slot?: MealSlot,
): Promise<Result<{ draft: MealPhotoDraft; meta: { model: string; fallbackUsed: boolean } }>> {
  const form = new FormData();
  form.append('audio', audioBlob, 'meal.webm');
  if (slot) form.append('slot', slot);

  const res = await fetch('/api/nutrition/parse-meal', {
    method: 'POST',
    body: form,
  });
  const body = (await res.json().catch(() => null)) as {
    draft?: MealPhotoDraft;
    meta?: { model: string; fallbackUsed: boolean };
    error?: { message?: string };
  } | null;

  if (!res.ok || !body?.draft) {
    return { ok: false, error: body?.error?.message ?? 'No se pudo analizar el audio de la comida.' };
  }
  return {
    ok: true,
    data: {
      draft: body.draft,
      meta: body.meta ?? { model: 'ai', fallbackUsed: false },
    },
  };
}

export async function parseMealTextApi(
  text: string,
  slot?: MealSlot,
): Promise<Result<{ draft: MealPhotoDraft; meta: { model: string; fallbackUsed: boolean } }>> {
  const res = await fetch('/api/nutrition/parse-meal', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, ...(slot ? { slot } : {}) }),
  });
  const body = (await res.json().catch(() => null)) as {
    draft?: MealPhotoDraft;
    meta?: { model: string; fallbackUsed: boolean };
    error?: { message?: string };
  } | null;

  if (!res.ok || !body?.draft) {
    return { ok: false, error: body?.error?.message ?? 'No se pudo interpretar la comida.' };
  }
  return {
    ok: true,
    data: {
      draft: body.draft,
      meta: body.meta ?? { model: 'ai', fallbackUsed: false },
    },
  };
}

export async function saveFoodToCatalog(
  input: FoodInput,
): Promise<Result<FoodRow>> {
  const client = getBackendClient();

  if (input.external_source !== 'custom' && input.external_id) {
    const existing = await client
      .from('foods')
      .select('*')
      .eq('external_source', input.external_source)
      .eq('external_id', input.external_id)
      .maybeSingle();

    if (existing.data) {
      return { ok: true, data: existing.data };
    }
  }

  let savedFood: FoodRow;
  if (input.id) {
    const { data, error } = await client
      .from('foods')
      .update({
        barcode: input.barcode,
        name: input.name,
        name_es: input.name_es,
        brand: input.brand,
        category: input.category,
        kcal_100g: input.kcal_100g,
        protein_100g: input.protein_100g,
        carbs_100g: input.carbs_100g,
        fat_100g: input.fat_100g,
        fiber_100g: input.fiber_100g,
        sugar_100g: input.sugar_100g,
        sodium_mg_100g: input.sodium_mg_100g,
        nutriscore: input.nutriscore,
        is_clean: input.is_clean,
      })
      .eq('id', input.id)
      .select('*')
      .single();
    if (error || !data) {
      logger.error('nutrition.food.update_failed', { code: error?.code });
      return { ok: false, error: 'No se pudo actualizar el alimento.' };
    }
    savedFood = data;
  } else {
    const { data, error } = await client
      .from('foods')
      .insert({
        external_source: input.external_source,
        external_id: input.external_id,
        barcode: input.barcode,
        name: input.name,
        name_es: input.name_es,
        brand: input.brand,
        category: input.category,
        kcal_100g: input.kcal_100g,
        protein_100g: input.protein_100g,
        carbs_100g: input.carbs_100g,
        fat_100g: input.fat_100g,
        fiber_100g: input.fiber_100g,
        sugar_100g: input.sugar_100g,
        sodium_mg_100g: input.sodium_mg_100g,
        nutriscore: input.nutriscore,
        is_clean: input.is_clean,
      })
      .select('*')
      .single();
    if (error || !data) {
      logger.error('nutrition.food.insert_failed', { code: error?.code });
      return { ok: false, error: 'No se pudo guardar el alimento.' };
    }
    savedFood = data;
  }

  if (input.servings.length > 0 && !input.id) {
    const servingRows = input.servings.map((s) => ({
      food_id: savedFood.id,
      external_serving_id: s.external_serving_id,
      label: s.label,
      grams: s.grams,
      is_default: s.is_default,
    }));
    const sRes = await client.from('food_servings').insert(servingRows);
    if (sRes.error) {
      logger.warn('nutrition.food_servings.insert_failed', { code: sRes.error.code });
    }
  }

  return { ok: true, data: savedFood };
}

export async function archiveFood(id: string): Promise<Result<boolean>> {
  const client = getBackendClient();
  const { error } = await client
    .from('foods')
    .update({ archived_at: new Date().toISOString() })
    .eq('id', id);
  if (error) {
    logger.error('nutrition.food.archive_failed', { code: error.code });
    return { ok: false, error: 'No se pudo archivar el alimento.' };
  }
  return { ok: true, data: true };
}

export async function saveRecipeWithIngredients(input: RecipeInput): Promise<Result<RecipeRow>> {
  const client = getBackendClient();
  let recipe: RecipeRow;

  if (input.id) {
    const { data, error } = await client
      .from('recipes')
      .update({
        title: input.title,
        instructions_md: input.instructions_md,
        servings: input.servings,
        prep_min: input.prep_min,
        meal_slot: input.meal_slot,
        is_clean: input.is_clean,
        tags: input.tags,
      })
      .eq('id', input.id)
      .select('*')
      .single();
    if (error || !data) {
      logger.error('nutrition.recipe.update_failed', { code: error?.code });
      return { ok: false, error: 'No se pudo actualizar la receta.' };
    }
    recipe = data;
    await client.from('recipe_ingredients').delete().eq('recipe_id', recipe.id);
  } else {
    const { data, error } = await client
      .from('recipes')
      .insert({
        title: input.title,
        instructions_md: input.instructions_md,
        servings: input.servings,
        prep_min: input.prep_min,
        meal_slot: input.meal_slot,
        is_clean: input.is_clean,
        tags: input.tags,
      })
      .select('*')
      .single();
    if (error || !data) {
      logger.error('nutrition.recipe.insert_failed', { code: error?.code });
      return { ok: false, error: 'No se pudo crear la receta.' };
    }
    recipe = data;
  }

  if (input.ingredients.length > 0) {
    const rows = input.ingredients.map((ing) => ({
      recipe_id: recipe.id,
      food_id: ing.food_id,
      serving_id: ing.serving_id,
      quantity: ing.quantity,
      grams: ing.grams,
      note: ing.note,
    }));
    const iRes = await client.from('recipe_ingredients').insert(rows);
    if (iRes.error) {
      logger.error('nutrition.recipe_ingredients.insert_failed', { code: iRes.error.code });
      return { ok: false, error: 'La receta se guardó, pero fallaron sus ingredientes.' };
    }
  }

  return { ok: true, data: recipe };
}

export async function archiveRecipe(id: string): Promise<Result<boolean>> {
  const client = getBackendClient();
  const { error } = await client
    .from('recipes')
    .update({ archived_at: new Date().toISOString() })
    .eq('id', id);
  if (error) {
    logger.error('nutrition.recipe.archive_failed', { code: error.code });
    return { ok: false, error: 'No se pudo archivar la receta.' };
  }
  return { ok: true, data: true };
}

export async function saveMealPlanEntry(input: MealPlanEntryInput): Promise<Result<MealPlanEntryRow>> {
  const client = getBackendClient();
  const { data, error } = await client
    .from('meal_plan_entries')
    .insert({
      local_date: input.local_date,
      slot: input.slot,
      recipe_id: input.recipe_id,
      food_id: input.food_id,
      label: input.label,
      servings: input.servings,
      notes: input.notes,
    })
    .select('*')
    .single();
  if (error || !data) {
    logger.error('nutrition.meal_plan.insert_failed', { code: error?.code });
    return { ok: false, error: 'No se pudo agregar al plan semanal.' };
  }
  return { ok: true, data };
}

export async function deleteMealPlanEntry(id: string): Promise<Result<boolean>> {
  const client = getBackendClient();
  const { error } = await client.from('meal_plan_entries').delete().eq('id', id);
  if (error) {
    logger.error('nutrition.meal_plan.delete_failed', { code: error.code });
    return { ok: false, error: 'No se pudo quitar del plan semanal.' };
  }
  return { ok: true, data: true };
}

export async function saveFoodSwap(input: FoodSwapInput): Promise<Result<FoodSwapRow>> {
  const client = getBackendClient();
  const { data, error } = await client
    .from('food_swaps')
    .insert({
      food_id: input.food_id,
      alternative_food_id: input.alternative_food_id,
      reason: input.reason,
    })
    .select('*')
    .single();
  if (error || !data) {
    logger.error('nutrition.swap.insert_failed', { code: error?.code });
    return { ok: false, error: 'No se pudo guardar la alternativa.' };
  }
  return { ok: true, data };
}

export async function deleteFoodSwap(id: string): Promise<Result<boolean>> {
  const client = getBackendClient();
  const { error } = await client.from('food_swaps').delete().eq('id', id);
  if (error) {
    logger.error('nutrition.swap.delete_failed', { code: error.code });
    return { ok: false, error: 'No se pudo eliminar la alternativa.' };
  }
  return { ok: true, data: true };
}

export async function sendRecipeToShopping(recipe: RecipeWithMacros): Promise<Result<number>> {
  if (recipe.ingredients.length === 0) {
    return { ok: false, error: 'Esta receta aún no tiene ingredientes.' };
  }
  const client = getBackendClient();
  const listRes = await client.rpc('ensure_default_shopping_lists');
  if (listRes.error || !Array.isArray(listRes.data) || listRes.data.length === 0) {
    return { ok: false, error: 'No se pudo abrir la lista de compras.' };
  }
  const superList = listRes.data[0] as { id: string };
  const basePos = Date.now();
  const rows = recipe.ingredients.map((ing, idx) => ({
    list_id: superList.id,
    name: ing.food_name.slice(0, 140),
    quantity: Math.max(1, Math.round(ing.grams)),
    unit: 'g',
    notes: `Receta: ${recipe.title}`.slice(0, 300),
    position: basePos + idx,
    recipe_id: recipe.id,
  }));

  const insertRes = await client.from('shopping_items').insert(rows);
  if (insertRes.error) {
    logger.error('nutrition.shopping.recipe_failed', { code: insertRes.error.code });
    return { ok: false, error: 'No se pudieron enviar los ingredientes a Compras.' };
  }
  return { ok: true, data: rows.length };
}

export async function sendMealPlanWeekToShopping(
  entries: MealPlanEntryWithMeta[],
  recipes: RecipeWithMacros[],
): Promise<Result<number>> {
  if (entries.length === 0) {
    return { ok: false, error: 'No hay comidas en el plan semanal.' };
  }
  const aggregated = new Map<string, { name: string; grams: number; recipeId: string | null }>();
  const recipeMap = new Map(recipes.map((r) => [r.id, r]));

  for (const entry of entries) {
    if (entry.recipe_id) {
      const recipe = recipeMap.get(entry.recipe_id);
      if (recipe) {
        const mult = Number(entry.servings) / Math.max(0.1, Number(recipe.servings));
        for (const ing of recipe.ingredients) {
          const key = `food:${ing.food_id}`;
          const prev = aggregated.get(key);
          const addGrams = ing.grams * mult;
          aggregated.set(key, {
            name: ing.food_name,
            grams: (prev?.grams ?? 0) + addGrams,
            recipeId: recipe.id,
          });
        }
        continue;
      }
    }
    const key = `label:${entry.display_title.toLowerCase()}`;
    const prev = aggregated.get(key);
    aggregated.set(key, {
      name: entry.display_title,
      grams: (prev?.grams ?? 0) + Math.max(1, Number(entry.servings)),
      recipeId: null,
    });
  }

  const client = getBackendClient();
  const listRes = await client.rpc('ensure_default_shopping_lists');
  if (listRes.error || !Array.isArray(listRes.data) || listRes.data.length === 0) {
    return { ok: false, error: 'No se pudo abrir la lista de compras.' };
  }
  const superList = listRes.data[0] as { id: string };
  const basePos = Date.now();
  const rows = Array.from(aggregated.entries()).map(([key, item], idx) => ({
    list_id: superList.id,
    name: item.name.slice(0, 140),
    quantity: Math.max(1, Math.round(item.grams)),
    unit: key.startsWith('food:') ? 'g' : 'porción',
    notes: 'Plan semanal de comidas',
    position: basePos + idx,
    recipe_id: item.recipeId,
  }));

  const insertRes = await client.from('shopping_items').insert(rows);
  if (insertRes.error) {
    logger.error('nutrition.shopping.plan_failed', { code: insertRes.error.code });
    return { ok: false, error: 'No se pudo enviar el plan a Compras.' };
  }
  return { ok: true, data: rows.length };
}
