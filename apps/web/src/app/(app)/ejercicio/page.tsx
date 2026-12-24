import { Suspense } from 'react';
import type { Metadata } from 'next';
import { FitnessWorkspace } from '@/modules/fitness';
import EjercicioLoading from '@/app/(app)/ejercicio/loading';

export const metadata: Metadata = {
  title: 'Ejercicio',
};

export default function EjercicioPage() {
  return (
    <Suspense fallback={<EjercicioLoading />}>
      <FitnessWorkspace />
    </Suspense>
  );
}
