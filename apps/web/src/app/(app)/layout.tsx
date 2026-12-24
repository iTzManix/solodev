import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { verifyServerSession } from '@/shared/lib/server-auth';
import { AppShell } from '@/shared/ui/AppShell';

export default async function AuthenticatedAppLayout({ children }: { children: ReactNode }) {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  const host = headerStore.get('host') ?? '';
  const proto = headerStore.get('x-forwarded-proto') ?? 'https';
  const secureCookies = proto === 'https' || host.startsWith('localhost');

  const auth = await verifyServerSession({
    cookies: cookieStore,
    secureCookies,
  });

  if (!auth.user) {
    redirect('/login');
  }

  return (
    <AppShell userEmail={auth.user.email} userName={auth.user.name ?? null}>
      {children}
    </AppShell>
  );
}
