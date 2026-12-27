import { Suspense } from 'react';
import type { Metadata } from 'next';
import { InsightsWorkspace } from '@/modules/insights';
import ResumenLoading from '@/app/(app)/resumen/loading';

export const metadata: Metadata = {
  title: 'Resumen y Revisión',
};

export default function ResumenPage() {
  return (
    <Suspense fallback={<ResumenLoading />}>
      <InsightsWorkspace />
    </Suspense>
  );
}
