import { cookies, headers } from 'next/headers';
import { NextResponse } from 'next/server';
import { verifyServerSession } from '@/shared/lib/server-auth';
import { logger } from '@/shared/lib/logger';
import { pushSubscribeSchema, pushUnsubscribeSchema } from '@/modules/notifications/schemas';
import {
  deletePushSubscriptionInGo,
  getVapidPublicKey,
  hashEndpoint,
  isJobsServiceConfigured,
  upsertPushSubscriptionInGo,
} from '@/modules/notifications/server/jobs-client';

function isSameOrigin(originHeader: string | null, hostHeader: string | null): boolean {
  if (!originHeader || !hostHeader) return true;
  try {
    return new URL(originHeader).host === hostHeader;
  } catch {
    return false;
  }
}

async function authorizeRequest(checkOrigin: boolean) {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  const host = headerStore.get('host');
  const origin = headerStore.get('origin');
  const proto = headerStore.get('x-forwarded-proto') ?? 'https';
  const secureCookies = proto === 'https' || Boolean(host?.startsWith('localhost'));

  if (checkOrigin && !isSameOrigin(origin, host)) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: { code: 'INVALID_ORIGIN', message: 'Origen no autorizado.' } },
        { status: 403 },
      ),
    };
  }

  const auth = await verifyServerSession({ cookies: cookieStore, secureCookies });
  if (!auth.user) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: { code: 'UNAUTHORIZED', message: 'Sesión requerida.' } },
        { status: 401 },
      ),
    };
  }

  return { ok: true as const, user: auth.user };
}

export async function GET() {
  const auth = await authorizeRequest(false);
  if (!auth.ok) return auth.response;

  return NextResponse.json({
    configured: isJobsServiceConfigured(),
    vapidPublicKey: getVapidPublicKey(),
  });
}

export async function POST(request: Request) {
  const auth = await authorizeRequest(true);
  if (!auth.ok) return auth.response;

  const rawBody = await request.json().catch(() => null);
  const parsed = pushSubscribeSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: 'INVALID_INPUT',
          message: parsed.error.issues[0]?.message ?? 'Datos de suscripción inválidos.',
        },
      },
      { status: 400 },
    );
  }

  const { deviceId, label, platform, subscription } = parsed.data;
  const result = await upsertPushSubscriptionInGo({
    ownerId: auth.user.id,
    deviceId,
    label,
    platform,
    endpoint: subscription.endpoint,
    p256dh: subscription.keys.p256dh,
    auth: subscription.keys.auth,
  });

  if (!result.ok) {
    logger.warn('push.subscribe.failed', { code: result.code });
    return NextResponse.json(
      { error: { code: result.code, message: result.message } },
      { status: result.status },
    );
  }

  return NextResponse.json({
    ok: true,
    deviceId,
    endpointHash: hashEndpoint(subscription.endpoint),
  });
}

export async function DELETE(request: Request) {
  const auth = await authorizeRequest(true);
  if (!auth.ok) return auth.response;

  const rawBody = await request.json().catch(() => null);
  const parsed = pushUnsubscribeSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: 'INVALID_INPUT',
          message: parsed.error.issues[0]?.message ?? 'Identificador inválido.',
        },
      },
      { status: 400 },
    );
  }

  const result = await deletePushSubscriptionInGo(auth.user.id, parsed.data.deviceId);
  if (!result.ok && result.code !== 'JOBS_NOT_CONFIGURED') {
    logger.warn('push.unsubscribe.failed', { code: result.code });
    return NextResponse.json(
      { error: { code: result.code, message: result.message } },
      { status: result.status },
    );
  }

  return NextResponse.json({ ok: true, deviceId: parsed.data.deviceId });
}
