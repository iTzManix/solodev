import { cookies, headers } from 'next/headers';
import { NextResponse } from 'next/server';
import { verifyServerSession } from '@/shared/lib/server-auth';

export async function GET() {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  const host = headerStore.get('host') ?? '';
  const proto = headerStore.get('x-forwarded-proto') ?? 'https';
  const secureCookies = proto === 'https' || host.startsWith('localhost');

  const auth = await verifyServerSession({
    cookies: cookieStore,
    secureCookies,
  });

  if (!auth.user) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Sesión requerida.' } },
      { status: 401 },
    );
  }

  return NextResponse.json({
    user: {
      id: auth.user.id,
      email: auth.user.email,
      name: auth.user.name,
    },
  });
}
