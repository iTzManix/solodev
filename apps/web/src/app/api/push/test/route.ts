import { cookies, headers } from 'next/headers';
import { NextResponse } from 'next/server';
import { verifyServerSession } from '@/shared/lib/server-auth';
import { logger } from '@/shared/lib/logger';
import { pushTestSchema } from '@/modules/notifications/schemas';
import { sendTestPushViaGo } from '@/modules/notifications/server/jobs-client';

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

  const auth = await verifyServerSession({ cookies: cookieStore, secureCookies });
  if (!auth.user) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Sesión requerida.' } },
      { status: 401 },
    );
  }

  const rawBody = await request.json().catch(() => ({}));
  const parsed = pushTestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: 'INVALID_INPUT',
          message: parsed.error.issues[0]?.message ?? 'Datos inválidos.',
        },
      },
      { status: 400 },
    );
  }

  const result = await sendTestPushViaGo({
    ownerId: auth.user.id,
    title: parsed.data.title ?? 'Prueba de solodev',
    body: parsed.data.body ?? 'Las notificaciones Web Push están activas en este dispositivo.',
    url: parsed.data.url ?? '/ajustes',
  });

  if (!result.ok) {
    logger.warn('push.test.failed', { code: result.code });
    return NextResponse.json(
      { error: { code: result.code, message: result.message } },
      { status: result.status },
    );
  }

  return NextResponse.json({ ok: true, summary: result.data.summary });
}
