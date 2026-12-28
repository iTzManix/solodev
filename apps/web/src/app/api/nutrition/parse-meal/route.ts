import { cookies, headers } from 'next/headers';
import { NextResponse } from 'next/server';
import { readNutritionEnv } from '@/shared/config/env';
import {
  createUserBackendClient,
  getServerSessionContext,
} from '@/shared/lib/server-auth';
import { detectAudioMimeFromBytes, MAX_AUDIO_BYTES } from '@/shared/lib/audio-magic';
import { logger } from '@/shared/lib/logger';
import { recordAiRequest } from '@/modules/ai/server/audit';
import { createAiProvider } from '@/modules/ai/server/provider-factory';
import { AI_HOURLY_LIMIT, checkAiRateLimit } from '@/modules/ai/server/rate-limit';
import { MEAL_SLOTS, parseMealTextRequestSchema } from '@/modules/nutrition/schemas';
import { parseMealFromAudio, parseMealFromText } from '@/modules/nutrition/server/parse-meal';
import { loadUserFoodsWithServings } from '@/modules/nutrition/server/user-foods-loader';
import type { MealSlot } from '@/modules/nutrition/types';

function isSameOrigin(originHeader: string | null, hostHeader: string | null): boolean {
  if (!originHeader || !hostHeader) return true;
  try {
    return new URL(originHeader).host === hostHeader;
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  const routeStartedAt = Date.now();
  const remainingBudgetMs = () => Math.max(0, 22_000 - (Date.now() - routeStartedAt));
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

  const contentType = request.headers.get('content-type') ?? '';
  const isAudio = contentType.includes('multipart/form-data');
  const featureName = isAudio ? 'nutrition_parse_meal_audio' : 'nutrition_parse_meal_text';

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
      feature: featureName,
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
          message: 'Las funciones de IA están apagadas en Ajustes. Usa registro rápido o manual.',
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
      feature: featureName,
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
          message: `Límite de ${AI_HOURLY_LIMIT} análisis de IA por hora alcanzado. Usa registro manual.`,
        },
      },
      { status: 429 },
    );
  }

  const [userFoods] = await Promise.all([loadUserFoodsWithServings(dbClient)]);
  const nutritionEnv = readNutritionEnv();
  const provider = createAiProvider({ aiEnabled: true, tier: 'fast' });

  let parsed: Awaited<ReturnType<typeof parseMealFromText>>;

  if (isAudio) {
    const formData = await request.formData().catch(() => null);
    if (!formData) {
      return NextResponse.json(
        { error: { code: 'INVALID_BODY', message: 'Envía el audio en multipart/form-data.' } },
        { status: 400 },
      );
    }

    const audioFile = formData.get('audio');
    if (!(audioFile instanceof File)) {
      return NextResponse.json(
        { error: { code: 'MISSING_AUDIO', message: 'Falta el audio grabado.' } },
        { status: 400 },
      );
    }

    if (audioFile.size === 0 || audioFile.size > MAX_AUDIO_BYTES) {
      return NextResponse.json(
        { error: { code: 'INVALID_SIZE', message: 'El audio debe pesar menos de 4 MB.' } },
        { status: 400 },
      );
    }

    const rawSlot = String(formData.get('slot') ?? '');
    const slot: MealSlot | undefined = (MEAL_SLOTS as readonly string[]).includes(rawSlot)
      ? (rawSlot as MealSlot)
      : undefined;

    const bytes = new Uint8Array(await audioFile.arrayBuffer());
    const detectedMime = detectAudioMimeFromBytes(bytes);
    if (!detectedMime) {
      return NextResponse.json(
        {
          error: {
            code: 'UNSUPPORTED_MIME',
            message: 'Formato de audio no compatible (usa WebM, Ogg, MP4, WAV o MP3).',
          },
        },
        { status: 400 },
      );
    }

    parsed = await parseMealFromAudio({
      provider,
      audioBytes: bytes,
      mimeType: detectedMime,
      slot,
      userFoods,
      usdaApiKey: nutritionEnv.usdaApiKey,
      enableExternal: true,
      enableWebLookup: true,
      budgetMs: remainingBudgetMs(),
    });
  } else {
    const rawBody = await request.json().catch(() => null);
    const parsedBody = parseMealTextRequestSchema.safeParse(rawBody);
    if (!parsedBody.success) {
      return NextResponse.json(
        {
          error: {
            code: 'INVALID_BODY',
            message: parsedBody.error.issues[0]?.message ?? 'Texto de comida inválido.',
          },
        },
        { status: 400 },
      );
    }

    parsed = await parseMealFromText({
      provider,
      text: parsedBody.data.text,
      slot: parsedBody.data.slot,
      userFoods,
      usdaApiKey: nutritionEnv.usdaApiKey,
      enableExternal: true,
      enableWebLookup: true,
      budgetMs: remainingBudgetMs(),
    });
  }

  if (!parsed.ok) {
    logger.warn('nutrition.parse_meal.failed', {
      feature: featureName,
      code: parsed.failure.code,
      provider: parsed.failure.provider,
      model: parsed.failure.model,
      latencyMs: parsed.failure.latencyMs,
      ...(parsed.failure.debugIssues ? { issues: parsed.failure.debugIssues } : {}),
    });
    await recordAiRequest(dbClient, {
      feature: featureName,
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
    feature: featureName,
    provider: parsed.meta.provider,
    model: parsed.meta.model,
    inputTokens: parsed.meta.inputTokens,
    outputTokens: parsed.meta.outputTokens,
    status: parsed.meta.fallbackUsed ? 'fallback_ok' : 'ok',
    latencyMs: parsed.meta.latencyMs,
  });

  return NextResponse.json({
    draft: parsed.draft,
    meta: {
      provider: parsed.meta.provider,
      model: parsed.meta.model,
      fallbackUsed: parsed.meta.fallbackUsed,
      latencyMs: parsed.meta.latencyMs,
    },
  });
}
