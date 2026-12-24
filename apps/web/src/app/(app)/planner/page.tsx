import { Suspense } from 'react';
import type { Metadata } from 'next';
import { PlannerWorkspace } from '@/modules/planner';
import PlannerLoading from '@/app/(app)/planner/loading';

export const metadata: Metadata = {
  title: 'Planner',
};

export default function PlannerPage() {
  return (
    <Suspense fallback={<PlannerLoading />}>
      <PlannerWorkspace />
    </Suspense>
  );
}
