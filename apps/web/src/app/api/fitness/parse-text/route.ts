import { cookies, headers } from 'next/headers';
import { NextResponse } from 'next/server';
import { DEFAULT_TIMEZONE, getLocalDateString } from '@/shared/lib/date';
import { verifyServerSession } from '@/shared/lib/server-auth';
import { parseTextInputSchema } from '@/modules/fitness/schemas';
import { parseWorkoutSummaryText } from '@/modules/fitness/lib/text-parser';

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

  const rawBody = await request.json().catch(() => null);
  const parsed = parseTextInputSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: 'INVALID_INPUT',
          message: parsed.error.issues[0]?.message ?? 'Texto de entrenamiento inválido.',
        },
      },
      { status: 400 },
    );
  }

  const localDate = parsed.data.local_date ?? getLocalDateString(new Date(), DEFAULT_TIMEZONE);
  const draft = parseWorkoutSummaryText(parsed.data.text, localDate);

  return NextResponse.json({ draft });
}
