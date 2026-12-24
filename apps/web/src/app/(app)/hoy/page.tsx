import { Suspense } from 'react';
import type { Metadata } from 'next';
import { HoyDashboardView } from '@/modules/dashboard';
import HoyLoading from '@/app/(app)/hoy/loading';

export const metadata: Metadata = {
  title: 'Hoy',
};

export default function HoyPage() {
  return (
    <Suspense fallback={<HoyLoading />}>
      <HoyDashboardView />
    </Suspense>
  );
}
