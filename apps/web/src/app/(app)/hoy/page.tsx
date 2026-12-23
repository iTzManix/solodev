import type { Metadata } from 'next';
import { HoyDashboardView } from '@/modules/dashboard';

export const metadata: Metadata = {
  title: 'Hoy',
};

export default async function HoyPage({
  searchParams,
}: {
  searchParams: Promise<{ checkin?: string }>;
}) {
  const params = await searchParams;
  return <HoyDashboardView initialOpenCheckin={params.checkin === '1'} />;
}
