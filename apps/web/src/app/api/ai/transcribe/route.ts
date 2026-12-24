import { cookies, headers } from 'next/headers';
import { NextResponse } from 'next/server';
import { createUserBackendClient, getServerSessionContext } from '@/shared/lib/server-auth';
import { detectAudioMimeFromBytes, MAX_AUDIO_BYTES } from '@/shared/lib/audio-magic';
import { logger } from '@/shared/lib/logger';
import { recordAiRequest } from '@/modules/ai/server/audit';
import { createAiProvider } from '@/modules/ai/server/provider-factory';
import { AI_HOURLY_LIMIT, checkAiRateLimit } from '@/modules/ai/server/rate-limit';
import { transcribeAudioBuffer } from '@/modules/ai/server/transcribe';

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
      feature: 'ai_transcribe_audio',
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
          message: 'Las funciones de IA están apagadas en Ajustes.',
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
      feature: 'ai_transcribe_audio',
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
          message: `Límite de ${AI_HOURLY_LIMIT} solicitudes de IA por hora alcanzado.`,
        },
      },
      { status: 429 },
    );
  }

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

  const rawCtx = String(formData.get('context') ?? '');
  const context: 'journal' | 'book_note' = rawCtx === 'book_note' ? 'book_note' : 'journal';

  const provider = createAiProvider({ aiEnabled: true, tier: 'fast' });
  const result = await transcribeAudioBuffer({
    provider,
    audioBytes: bytes,
    mimeType: detectedMime,
    context,
  });

  if (!result.ok) {
    logger.warn('ai.transcribe.failed', {
      code: result.failure.code,
      provider: result.failure.provider,
      model: result.failure.model,
      latencyMs: result.failure.latencyMs,
    });
    await recordAiRequest(dbClient, {
      feature: 'ai_transcribe_audio',
      provider: result.failure.provider,
      model: result.failure.model,
      inputTokens: result.failure.inputTokens ?? 0,
      outputTokens: result.failure.outputTokens ?? 0,
      status: result.failure.code === 'AI_RATE_LIMITED' ? 'rate_limited' : 'error',
      latencyMs: result.failure.latencyMs,
    });
    return NextResponse.json(
      { error: { code: result.failure.code, message: result.failure.message } },
      { status: result.failure.status },
    );
  }

  await recordAiRequest(dbClient, {
    feature: 'ai_transcribe_audio',
    provider: result.meta.provider,
    model: result.meta.model,
    inputTokens: result.meta.inputTokens,
    outputTokens: result.meta.outputTokens,
    status: result.meta.fallbackUsed ? 'fallback_ok' : 'ok',
    latencyMs: result.meta.latencyMs,
  });

  return NextResponse.json({
    text: result.text,
    meta: {
      provider: result.meta.provider,
      model: result.meta.model,
      fallbackUsed: result.meta.fallbackUsed,
      latencyMs: result.meta.latencyMs,
      remainingLastHour: Math.max(0, rate.remaining - 1),
    },
  });
}
