import type { Metadata } from 'next';
import { cookies, headers } from 'next/headers';
import { verifyServerSession } from '@/shared/lib/server-auth';
import { HoyFoundationView } from '@/modules/core';

export const metadata: Metadata = {
  title: 'Hoy',
};

export default async function HoyPage() {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  const host = headerStore.get('host') ?? '';
  const proto = headerStore.get('x-forwarded-proto') ?? 'https';
  const secureCookies = proto === 'https' || host.startsWith('localhost');

  const auth = await verifyServerSession({ cookies: cookieStore, secureCookies });

  return (
    <HoyFoundationView
      userName={auth.user?.name ?? null}
      userEmail={auth.user?.email ?? null}
    />
  );
}
