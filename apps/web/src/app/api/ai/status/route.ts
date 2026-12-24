import { cookies, headers } from 'next/headers';
import { NextResponse } from 'next/server';
import { readAiEnv } from '@/shared/config/env';
import { createUserBackendClient, getServerSessionContext } from '@/shared/lib/server-auth';
import type { AiProviderName, AiStatusPayload } from '@/modules/ai/types';

const HOURLY_LIMIT = 20;
const WINDOW_MS = 60 * 60 * 1000;

export async function GET() {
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

  const env = readAiEnv();
  const provider: AiProviderName = env.GEMINI_API_KEY
    ? 'gemini'
    : env.OPENROUTER_API_KEY
      ? 'openrouter'
      : 'none';
  const configured = provider !== 'none';

  const dbClient = session.accessToken ? createUserBackendClient(session.accessToken) : null;

  let aiEnabled = true;
  let usedLastHour = 0;

  if (dbClient) {
    const sinceIso = new Date(Date.now() - WINDOW_MS).toISOString();
    const [profileRes, usageRes] = await Promise.all([
      dbClient
        .from('profiles')
        .select('ai_enabled')
        .eq('owner_id', session.user.id)
        .maybeSingle(),
      dbClient
        .from('ai_requests')
        .select('id')
        .gte('created_at', sinceIso)
        .in('status', ['ok', 'fallback_ok', 'error'])
        .limit(HOURLY_LIMIT + 1),
    ]);

    if (profileRes.data) {
      aiEnabled = Boolean(profileRes.data.ai_enabled);
    }
    if (usageRes.data) {
      usedLastHour = usageRes.data.length;
    }
  }

  const payload: AiStatusPayload = {
    aiEnabled,
    configured,
    provider,
    primaryModel:
      provider === 'gemini'
        ? env.GEMINI_MODEL_PRIMARY
        : provider === 'openrouter'
          ? env.OPENROUTER_MODEL_VISION
          : null,
    fallbackModel: provider === 'gemini' ? env.GEMINI_MODEL_FALLBACK : null,
    hourlyLimit: HOURLY_LIMIT,
    usedLastHour,
    remainingLastHour: Math.max(0, HOURLY_LIMIT - usedLastHour),
  };

  return NextResponse.json(payload, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
