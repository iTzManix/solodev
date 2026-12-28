import { cookies, headers } from 'next/headers';
import { NextResponse } from 'next/server';
import { readNutritionEnv } from '@/shared/config/env';
import { logger } from '@/shared/lib/logger';
import {
  createUserBackendClient,
  getServerSessionContext,
} from '@/shared/lib/server-auth';
import { foodSearchQuerySchema } from '@/modules/nutrition/schemas';
import { normalizeFoodQuery, searchCommonFoods } from '@/modules/nutrition/lib/common-foods';
import { CompositeFoodProvider } from '@/modules/nutrition/server/food-provider';
import type { NormalizedFoodCandidate, NutriScore } from '@/modules/nutrition/types';

export async function GET(request: Request) {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  const host = headerStore.get('host');
  const proto = headerStore.get('x-forwarded-proto') ?? 'https';
  const secureCookies = proto === 'https' || Boolean(host?.startsWith('localhost'));

  const session = await getServerSessionContext({ cookies: cookieStore, secureCookies });
  if (!session.user) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Sesión requerida.' } },
      { status: 401 },
    );
  }

  const { searchParams } = new URL(request.url);
  const parsed = foodSearchQuerySchema.safeParse({
    q: searchParams.get('q') ?? '',
    source: searchParams.get('source') ?? 'all',
  });

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: 'INVALID_QUERY',
          message: parsed.error.issues[0]?.message ?? 'Parámetros de búsqueda inválidos.',
        },
      },
      { status: 400 },
    );
  }

  const { q, source } = parsed.data;
  const safeIlike = q.replaceAll(/[%,()]/g, '');
  const localResults: NormalizedFoodCandidate[] = [];

  if (session.accessToken && safeIlike) {
    const dbClient = createUserBackendClient(session.accessToken);
    if (dbClient) {
      const { data, error } = await dbClient
        .from('foods')
        .select('*')
        .is('archived_at', null)
        .or(`name.ilike.%${safeIlike}%,name_es.ilike.%${safeIlike}%,brand.ilike.%${safeIlike}%`)
        .limit(12);

      if (error) {
        logger.warn('nutrition.search.local_failed', { code: error.code });
      } else if (data) {
        for (const row of data) {
          localResults.push({
            local_id: row.id,
            external_source: row.external_source,
            external_id: row.external_id,
            barcode: row.barcode,
            name: row.name_es || row.name,
            name_es: row.name_es,
            brand: row.brand,
            category: row.category,
            kcal_100g: Number(row.kcal_100g),
            protein_100g: Number(row.protein_100g),
            carbs_100g: Number(row.carbs_100g),
            fat_100g: Number(row.fat_100g),
            fiber_100g: row.fiber_100g !== null ? Number(row.fiber_100g) : null,
            sugar_100g: row.sugar_100g !== null ? Number(row.sugar_100g) : null,
            sodium_mg_100g: row.sodium_mg_100g !== null ? Number(row.sodium_mg_100g) : null,
            nutriscore: (row.nutriscore as NutriScore | null) ?? null,
            is_clean: row.is_clean,
            cached_until: row.cached_until,
            servings: [],
          });
        }
      }
    }
  }

  const commonResults =
    source === 'all' || source === 'local'
      ? searchCommonFoods(q, 10).filter((item) => {
          const key = normalizeFoodQuery(item.name_es || item.name);
          return !localResults.some((loc) => normalizeFoodQuery(loc.name_es || loc.name) === key);
        })
      : [];

  const env = readNutritionEnv();
  let usda: NormalizedFoodCandidate[] = [];
  let off: NormalizedFoodCandidate[] = [];
  let warnings: string[] = [];

  if (source !== 'local') {
    const provider = new CompositeFoodProvider({ usdaApiKey: env.usdaApiKey });
    const ext = await provider.searchExternal(q, source);
    usda = ext.usda;
    off = ext.off;
    warnings = ext.warnings;
  }

  return NextResponse.json({
    results: [...localResults, ...commonResults, ...off, ...usda],
    meta: {
      localCount: localResults.length,
      commonCount: commonResults.length,
      offCount: off.length,
      usdaCount: usda.length,
      usdaUsingDemoKey: env.usingDemoKey,
      warnings,
    },
  });
}
