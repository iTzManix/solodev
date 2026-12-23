import { cookies, headers } from 'next/headers';
import { NextResponse } from 'next/server';
import { readNutritionEnv } from '@/shared/config/env';
import {
  createUserBackendClient,
  getServerSessionContext,
} from '@/shared/lib/server-auth';
import { logger } from '@/shared/lib/logger';
import { barcodeParamSchema } from '@/modules/nutrition/schemas';
import { CompositeFoodProvider } from '@/modules/nutrition/server/food-provider';
import type { NormalizedFoodCandidate, NutriScore } from '@/modules/nutrition/types';

export async function GET(
  _request: Request,
  context: { params: Promise<{ code: string }> },
) {
  const [cookieStore, headerStore, { code }] = await Promise.all([
    cookies(),
    headers(),
    context.params,
  ]);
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

  const parsed = barcodeParamSchema.safeParse(code);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: 'INVALID_BARCODE',
          message: parsed.error.issues[0]?.message ?? 'Código de barras inválido.',
        },
      },
      { status: 400 },
    );
  }

  const cleanCode = parsed.data;

  // Check local catalog first (0 external quota)
  if (session.accessToken) {
    const dbClient = createUserBackendClient(session.accessToken);
    if (dbClient) {
      const { data, error } = await dbClient
        .from('foods')
        .select('*')
        .is('archived_at', null)
        .eq('barcode', cleanCode)
        .limit(1)
        .maybeSingle();

      if (error) {
        logger.warn('nutrition.barcode.local_failed', { code: error.code });
      } else if (data) {
        const localItem: NormalizedFoodCandidate = {
          local_id: data.id,
          external_source: data.external_source,
          external_id: data.external_id,
          barcode: data.barcode,
          name: data.name_es || data.name,
          name_es: data.name_es,
          brand: data.brand,
          category: data.category,
          kcal_100g: Number(data.kcal_100g),
          protein_100g: Number(data.protein_100g),
          carbs_100g: Number(data.carbs_100g),
          fat_100g: Number(data.fat_100g),
          fiber_100g: data.fiber_100g !== null ? Number(data.fiber_100g) : null,
          sugar_100g: data.sugar_100g !== null ? Number(data.sugar_100g) : null,
          sodium_mg_100g: data.sodium_mg_100g !== null ? Number(data.sodium_mg_100g) : null,
          nutriscore: (data.nutriscore as NutriScore | null) ?? null,
          is_clean: data.is_clean,
          cached_until: data.cached_until,
          servings: [],
        };
        return NextResponse.json({ product: localItem, source: 'local' });
      }
    }
  }

  try {
    const env = readNutritionEnv();
    const provider = new CompositeFoodProvider({ usdaApiKey: env.usdaApiKey });
    const found = await provider.lookupBarcode(cleanCode);
    if (!found) {
      return NextResponse.json(
        {
          error: {
            code: 'NOT_FOUND',
            message: 'Producto no encontrado en Open Food Facts. Puedes crearlo manualmente.',
          },
        },
        { status: 404 },
      );
    }
    return NextResponse.json({ product: found, source: 'openfoodfacts' });
  } catch (err) {
    logger.warn('nutrition.barcode.upstream_failed', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      {
        error: {
          code: 'UPSTREAM_ERROR',
          message: 'Open Food Facts no respondió. Intenta nuevamente o créalo manualmente.',
        },
      },
      { status: 502 },
    );
  }
}
