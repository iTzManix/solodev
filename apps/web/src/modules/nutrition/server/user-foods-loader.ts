import type { BackendClient } from '@aws-amplifygen3/backend-client-js';
import type { Database } from '@/shared/types/database';
import type { FoodServingRow, FoodWithServings } from '@/modules/nutrition/types';

/**
 * Loads the authenticated user's active foods + servings under RLS for meal enrichment.
 */
export async function loadUserFoodsWithServings(
  dbClient: BackendClient<Database, 'public'> | null,
): Promise<FoodWithServings[]> {
  if (!dbClient) return [];

  const foodsRes = await dbClient
    .from('foods')
    .select('*')
    .is('archived_at', null)
    .order('name', { ascending: true })
    .limit(200);

  if (foodsRes.error || !foodsRes.data || foodsRes.data.length === 0) {
    return [];
  }

  const servingsRes = await dbClient
    .from('food_servings')
    .select('*')
    .limit(400);

  const servingsByFood = new Map<string, FoodServingRow[]>();
  if (!servingsRes.error && servingsRes.data) {
    for (const s of servingsRes.data) {
      const list = servingsByFood.get(s.food_id) ?? [];
      list.push(s);
      servingsByFood.set(s.food_id, list);
    }
  }

  return foodsRes.data.map((f) => ({
    ...f,
    servings: servingsByFood.get(f.id) ?? [],
  }));
}
