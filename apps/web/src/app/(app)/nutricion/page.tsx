import { Suspense } from 'react';
import type { Metadata } from 'next';
import { NutritionWorkspace } from '@/modules/nutrition';
import NutricionLoading from '@/app/(app)/nutricion/loading';

export const metadata: Metadata = {
  title: 'Nutrición',
};

export default function NutricionPage() {
  return (
    <Suspense fallback={<NutricionLoading />}>
      <NutritionWorkspace />
    </Suspense>
  );
}
