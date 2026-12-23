import type { Metadata } from 'next';
import { cookies, headers } from 'next/headers';
import { verifyServerSession } from '@/shared/lib/server-auth';
import { ProfileSettingsView } from '@/modules/core';

export const metadata: Metadata = {
  title: 'Ajustes',
};

export default async function AjustesPage() {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  const host = headerStore.get('host') ?? '';
  const proto = headerStore.get('x-forwarded-proto') ?? 'https';
  const secureCookies = proto === 'https' || host.startsWith('localhost');

  const auth = await verifyServerSession({ cookies: cookieStore, secureCookies });

  return (
    <ProfileSettingsView
      userEmail={auth.user?.email ?? null}
      userName={auth.user?.name ?? null}
    />
  );
}
