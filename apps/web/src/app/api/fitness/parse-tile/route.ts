import { cookies, headers } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  createUserBackendClient,
  getServerSessionContext,
} from '@/shared/lib/server-auth';
import { logger } from '@/shared/lib/logger';
import { recordAiRequest } from '@/modules/ai/server/audit';
import { createAiProvider } from '@/modules/ai/server/provider-factory';
import { AI_HOURLY_LIMIT, checkAiRateLimit } from '@/modules/ai/server/rate-limit';
import { MAX_TILE_BYTES, MAX_TILES } from '@/modules/fitness/lib/tile-slicer';
import { detectImageMimeFromBytes } from '@/modules/fitness/server/image-magic';
import { parseFitnessTileBuffer } from '@/modules/fitness/server/parse-tile';

function isSameOrigin(originHeader: string | null, hostHeader: string | null): boolean {
  if (!originHeader || !hostHeader) return true;
  try {
    return new URL(originHeader).host === hostHeader;
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  const host = headerStore.get('host');
  const origin = headerStore.get('origin');
  const proto = headerStore.get('x-forwarded-proto') ?? 'https';
  const secureCookies = proto === 'https' || Boolean(host?.startsWith('localhost'));

  if (!isSameOrigin(origin, host)) {
    return NextResponse.json(
      { error: { code: 'INVALID_ORIGIN', message: 'Origen no autorizado.' } },
      { status: 403 },
    );
  }

  const session = await getServerSessionContext({ cookies: cookieStore, secureCookies });
  if (!session.user) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Sesión requerida.' } },
      { status: 401 },
    );
  }

  const dbClient = session.accessToken ? createUserBackendClient(session.accessToken) : null;

  let aiEnabled = true;
  if (dbClient) {
    const profileRes = await dbClient
      .from('profiles')
      .select('ai_enabled')
      .eq('owner_id', session.user.id)
      .maybeSingle();
    if (profileRes.data) {
      aiEnabled = Boolean(profileRes.data.ai_enabled);
    }
  }

  if (!aiEnabled) {
    await recordAiRequest(dbClient, {
      feature: 'fitness_parse_tile',
      provider: 'none',
      model: 'none',
      inputTokens: 0,
      outputTokens: 0,
      status: 'disabled',
      latencyMs: 0,
    });
    return NextResponse.json(
      {
        error: {
          code: 'AI_DISABLED',
          message: 'Las funciones de IA están apagadas en Ajustes. Usa registro manual o texto.',
        },
      },
      { status: 403 },
    );
  }

  const rate = await checkAiRateLimit({
    ownerId: session.user.id,
    client: dbClient,
    limit: AI_HOURLY_LIMIT,
  });

  if (!rate.allowed) {
    await recordAiRequest(dbClient, {
      feature: 'fitness_parse_tile',
      provider: 'none',
      model: 'none',
      inputTokens: 0,
      outputTokens: 0,
      status: 'rate_limited',
      latencyMs: 0,
    });
    return NextResponse.json(
      {
        error: {
          code: 'AI_RATE_LIMITED',
          message: `Límite de ${AI_HOURLY_LIMIT} análisis de IA por hora alcanzado. Intenta más tarde o registra manual.`,
        },
      },
      { status: 429 },
    );
  }

  const formData = await request.formData().catch(() => null);
  if (!formData) {
    return NextResponse.json(
      { error: { code: 'INVALID_BODY', message: 'Adjunta la franja en formato multipart/form-data.' } },
      { status: 400 },
    );
  }

  const tileFile = formData.get('tile');
  if (!(tileFile instanceof File)) {
    return NextResponse.json(
      { error: { code: 'MISSING_TILE', message: 'Falta la imagen de la franja.' } },
      { status: 400 },
    );
  }

  if (tileFile.size === 0 || tileFile.size > MAX_TILE_BYTES) {
    return NextResponse.json(
      { error: { code: 'INVALID_SIZE', message: 'Cada franja debe pesar menos de 4 MB.' } },
      { status: 400 },
    );
  }

  const tileIndexRaw = Number.parseInt(String(formData.get('tileIndex') ?? '0'), 10);
  const totalTilesRaw = Number.parseInt(String(formData.get('totalTiles') ?? '1'), 10);

  if (
    !Number.isInteger(tileIndexRaw) ||
    !Number.isInteger(totalTilesRaw) ||
    totalTilesRaw < 1 ||
    totalTilesRaw > MAX_TILES ||
    tileIndexRaw < 0 ||
    tileIndexRaw >= totalTilesRaw
  ) {
    return NextResponse.json(
      { error: { code: 'INVALID_TILE_INDEX', message: 'Índice de franja inválido.' } },
      { status: 400 },
    );
  }

  const bytes = new Uint8Array(await tileFile.arrayBuffer());
  const detectedMime = detectImageMimeFromBytes(bytes);
  if (!detectedMime) {
    return NextResponse.json(
      { error: { code: 'UNSUPPORTED_MIME', message: 'Formato de imagen no permitido (usa JPG, PNG o WebP).' } },
      { status: 400 },
    );
  }

  const provider = createAiProvider({ aiEnabled: true });
  const parsed = await parseFitnessTileBuffer({
    provider,
    imageBytes: bytes,
    mimeType: detectedMime,
    tileIndex: tileIndexRaw,
    totalTiles: totalTilesRaw,
  });

  if (!parsed.ok) {
    logger.warn('fitness.parse_tile.failed', {
      code: parsed.failure.code,
      provider: parsed.failure.provider,
      model: parsed.failure.model,
      latencyMs: parsed.failure.latencyMs,
    });
    await recordAiRequest(dbClient, {
      feature: 'fitness_parse_tile',
      provider: parsed.failure.provider,
      model: parsed.failure.model,
      inputTokens: parsed.failure.inputTokens ?? 0,
      outputTokens: parsed.failure.outputTokens ?? 0,
      status: parsed.failure.code === 'AI_RATE_LIMITED' ? 'rate_limited' : 'error',
      latencyMs: parsed.failure.latencyMs,
    });
    return NextResponse.json(
      { error: { code: parsed.failure.code, message: parsed.failure.message } },
      { status: parsed.failure.status },
    );
  }

  await recordAiRequest(dbClient, {
    feature: 'fitness_parse_tile',
    provider: parsed.meta.provider,
    model: parsed.meta.model,
    inputTokens: parsed.meta.inputTokens,
    outputTokens: parsed.meta.outputTokens,
    status: parsed.meta.fallbackUsed ? 'fallback_ok' : 'ok',
    latencyMs: parsed.meta.latencyMs,
  });

  return NextResponse.json({
    tile: parsed.tile,
    meta: {
      provider: parsed.meta.provider,
      model: parsed.meta.model,
      fallbackUsed: parsed.meta.fallbackUsed,
      latencyMs: parsed.meta.latencyMs,
    },
  });
}
