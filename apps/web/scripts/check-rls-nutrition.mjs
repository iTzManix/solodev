/**
 * RLS isolation verification for F6 Nutrition tables & view.
 *
 * Usage against local stack or preview ONLY (never production):
 *   AMPLIFY_BACKEND_URL=... AMPLIFY_BACKEND_PUBLISHABLE_KEY=... \
 *   RLS_USER_A_EMAIL=... RLS_USER_B_EMAIL=... RLS_TEST_PASSWORD=... \
 *   bun scripts/check-rls-nutrition.mjs
 */
import { createClientFromEnv } from '@aws-amplifygen3/backend-client-js';

const emailA = process.env.RLS_USER_A_EMAIL;
const emailB = process.env.RLS_USER_B_EMAIL;
const password = process.env.RLS_TEST_PASSWORD;

if (!emailA || !emailB || !password) {
  console.error('Missing RLS_USER_A_EMAIL, RLS_USER_B_EMAIL or RLS_TEST_PASSWORD.');
  process.exit(1);
}

async function signInAs(email) {
  const client = createClientFromEnv();
  const res = await client.auth.signIn.email({ email, password });
  if (res.error) throw new Error(`Sign-in failed for ${email}: ${res.error.code ?? res.error.message}`);
  return client;
}

const a = await signInAs(emailA);
const b = await signInAs(emailB);
const anon = createClientFromEnv();

const stamp = Date.now();

const planRes = await a
  .from('diet_plans')
  .insert({ name: `RLS Plan ${stamp}`, kcal_target: 2100 })
  .select('id')
  .single();
if (planRes.error) throw new Error(`diet_plans insert: ${planRes.error.message}`);

const food1Res = await a
  .from('foods')
  .insert({ name: `RLS Food A ${stamp}`, kcal_100g: 150, protein_100g: 20 })
  .select('id')
  .single();
if (food1Res.error) throw new Error(`foods A insert: ${food1Res.error.message}`);

const food2Res = await a
  .from('foods')
  .insert({ name: `RLS Food B ${stamp}`, kcal_100g: 200, protein_100g: 10 })
  .select('id')
  .single();
if (food2Res.error) throw new Error(`foods B insert: ${food2Res.error.message}`);

const servRes = await a
  .from('food_servings')
  .insert({ food_id: food1Res.data.id, label: '1 unidad', grams: 100 })
  .select('id')
  .single();
if (servRes.error) throw new Error(`food_servings insert: ${servRes.error.message}`);

const recipeRes = await a
  .from('recipes')
  .insert({ title: `RLS Recipe ${stamp}`, servings: 2 })
  .select('id')
  .single();
if (recipeRes.error) throw new Error(`recipes insert: ${recipeRes.error.message}`);

const riRes = await a
  .from('recipe_ingredients')
  .insert({ recipe_id: recipeRes.data.id, food_id: food1Res.data.id, grams: 200 })
  .select('id')
  .single();
if (riRes.error) throw new Error(`recipe_ingredients insert: ${riRes.error.message}`);

const mpRes = await a
  .from('meal_plan_entries')
  .insert({ local_date: '2026-12-23', slot: 'lunch', recipe_id: recipeRes.data.id })
  .select('id')
  .single();
if (mpRes.error) throw new Error(`meal_plan_entries insert: ${mpRes.error.message}`);

const mealRes = await a
  .from('meal_logs')
  .insert({
    local_date: '2026-12-23',
    slot: 'lunch',
    label: `RLS Meal ${stamp}`,
    kcal: 500,
    is_clean_meal: true,
  })
  .select('id')
  .single();
if (mealRes.error) throw new Error(`meal_logs insert: ${mealRes.error.message}`);

const swapRes = await a
  .from('food_swaps')
  .insert({ food_id: food1Res.data.id, alternative_food_id: food2Res.data.id, reason: 'RLS' })
  .select('id')
  .single();
if (swapRes.error) throw new Error(`food_swaps insert: ${swapRes.error.message}`);

const waterRes = await a
  .from('water_logs')
  .insert({ local_date: '2026-12-23', amount_ml: 500 })
  .select('id')
  .single();
if (waterRes.error) throw new Error(`water_logs insert: ${waterRes.error.message}`);

try {
  const checks = {
    bCannotSeePlan: ((await b.from('diet_plans').select('id').eq('id', planRes.data.id)).data?.length ?? 0) === 0,
    bCannotSeeFood: ((await b.from('foods').select('id').eq('id', food1Res.data.id)).data?.length ?? 0) === 0,
    bCannotSeeServing: ((await b.from('food_servings').select('id').eq('id', servRes.data.id)).data?.length ?? 0) === 0,
    bCannotSeeRecipe: ((await b.from('recipes').select('id').eq('id', recipeRes.data.id)).data?.length ?? 0) === 0,
    bCannotSeeRecipeMacros:
      ((await b.from('recipe_macros').select('recipe_id').eq('recipe_id', recipeRes.data.id)).data?.length ?? 0) === 0,
    bCannotSeeIngredient:
      ((await b.from('recipe_ingredients').select('id').eq('id', riRes.data.id)).data?.length ?? 0) === 0,
    bCannotSeeMealPlan:
      ((await b.from('meal_plan_entries').select('id').eq('id', mpRes.data.id)).data?.length ?? 0) === 0,
    bCannotSeeMealLog:
      ((await b.from('meal_logs').select('id').eq('id', mealRes.data.id)).data?.length ?? 0) === 0,
    bCannotSeeSwap:
      ((await b.from('food_swaps').select('id').eq('id', swapRes.data.id)).data?.length ?? 0) === 0,
    bCannotSeeWater:
      ((await b.from('water_logs').select('id').eq('id', waterRes.data.id)).data?.length ?? 0) === 0,
    anonBlocked: false,
  };

  const anonFoods = await anon.from('foods').select('id');
  const anonMeals = await anon.from('meal_logs').select('id');
  const anonMacros = await anon.from('recipe_macros').select('recipe_id');
  checks.anonBlocked =
    (Boolean(anonFoods.error) || (anonFoods.data?.length ?? 0) === 0) &&
    (Boolean(anonMeals.error) || (anonMeals.data?.length ?? 0) === 0) &&
    (Boolean(anonMacros.error) || (anonMacros.data?.length ?? 0) === 0);

  const ok = Object.values(checks).every(Boolean);
  console.log(JSON.stringify({ checks, ok }, null, 2));
  process.exitCode = ok ? 0 : 1;
} finally {
  await a.from('water_logs').delete().eq('id', waterRes.data.id);
  await a.from('food_swaps').delete().eq('id', swapRes.data.id);
  await a.from('meal_logs').delete().eq('id', mealRes.data.id);
  await a.from('meal_plan_entries').delete().eq('id', mpRes.data.id);
  await a.from('recipe_ingredients').delete().eq('id', riRes.data.id);
  await a.from('recipes').delete().eq('id', recipeRes.data.id);
  await a.from('food_servings').delete().eq('id', servRes.data.id);
  await a.from('foods').delete().eq('id', food2Res.data.id);
  await a.from('foods').delete().eq('id', food1Res.data.id);
  await a.from('diet_plans').delete().eq('id', planRes.data.id);
}
