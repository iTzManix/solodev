import { cookies, headers } from 'next/headers';
import { NextResponse } from 'next/server';
import { verifyServerSession } from '@/shared/lib/server-auth';
import { logger } from '@/shared/lib/logger';
import {
  reminderScheduleDeleteSchema,
  reminderScheduleSyncSchema,
} from '@/modules/notifications/schemas';
import { buildEventBridgeExpression } from '@/modules/notifications/lib/schedule-expression';
import { deleteScheduleInGo, upsertScheduleInGo } from '@/modules/notifications/server/jobs-client';

function isSameOrigin(originHeader: string | null, hostHeader: string | null): boolean {
  if (!originHeader || !hostHeader) return true;
  try {
    return new URL(originHeader).host === hostHeader;
  } catch {
    return false;
  }
}

async function authorizeRequest() {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  const host = headerStore.get('host');
  const origin = headerStore.get('origin');
  const proto = headerStore.get('x-forwarded-proto') ?? 'https';
  const secureCookies = proto === 'https' || Boolean(host?.startsWith('localhost'));

  if (!isSameOrigin(origin, host)) {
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

async function handleUpsert(request: Request) {
  const auth = await authorizeRequest();
  if (!auth.ok) return auth.response;

  const rawBody = await request.json().catch(() => null);
  const parsed = reminderScheduleSyncSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: 'INVALID_INPUT',
          message: parsed.error.issues[0]?.message ?? 'Datos del recordatorio inválidos.',
        },
      },
      { status: 400 },
    );
  }

  const data = parsed.data;
  let expression: string;
  try {
    expression = buildEventBridgeExpression({
      mode: data.mode,
      localDate: data.localDate,
      localTime: data.localTime,
      weekdays: data.weekdays,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: {
          code: 'INVALID_SCHEDULE',
          message: err instanceof Error ? err.message : 'Expresión horaria inválida.',
        },
      },
      { status: 400 },
    );
  }

  const result = await upsertScheduleInGo({
    name: data.schedulerName,
    expression,
    timezone: data.timezone,
    payload: {
      owner_id: auth.user.id,
      reminder_id: data.reminderId,
      title: data.title,
      body: data.body,
      url: data.targetUrl,
      tag: data.schedulerName,
    },
  });

  if (!result.ok) {
    logger.warn('reminder.sync.failed', { code: result.code });
    return NextResponse.json(
      { error: { code: result.code, message: result.message } },
      { status: result.status },
    );
  }

  return NextResponse.json({ ok: true, name: data.schedulerName, expression });
}

export async function POST(request: Request) {
  return handleUpsert(request);
}

export async function PATCH(request: Request) {
  return handleUpsert(request);
}

export async function DELETE(request: Request) {
  const auth = await authorizeRequest();
  if (!auth.ok) return auth.response;

  const rawBody = await request.json().catch(() => null);
  const parsed = reminderScheduleDeleteSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: 'INVALID_INPUT',
          message: parsed.error.issues[0]?.message ?? 'Nombre de recordatorio inválido.',
        },
      },
      { status: 400 },
    );
  }

  const result = await deleteScheduleInGo(parsed.data.schedulerName);
  if (!result.ok && result.code !== 'JOBS_NOT_CONFIGURED') {
    logger.warn('reminder.delete.failed', { code: result.code });
    return NextResponse.json(
      { error: { code: result.code, message: result.message } },
      { status: result.status },
    );
  }

  return NextResponse.json({ ok: true, name: parsed.data.schedulerName });
}
