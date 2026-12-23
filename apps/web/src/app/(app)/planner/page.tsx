import type { Metadata } from 'next';
import { cookies, headers } from 'next/headers';
import { verifyServerSession } from '@/shared/lib/server-auth';
import { PlannerWorkspace } from '@/modules/planner';

export const metadata: Metadata = {
  title: 'Planner',
};

export default async function PlannerPage() {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  const host = headerStore.get('host') ?? '';
  const proto = headerStore.get('x-forwarded-proto') ?? 'https';
  const secureCookies = proto === 'https' || host.startsWith('localhost');

  const auth = await verifyServerSession({ cookies: cookieStore, secureCookies });

  return <PlannerWorkspace userName={auth.user?.name ?? null} />;
}
