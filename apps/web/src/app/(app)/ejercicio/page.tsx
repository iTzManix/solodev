import type { Metadata } from 'next';
import { FitnessWorkspace } from '@/modules/fitness';

export const metadata: Metadata = {
  title: 'Ejercicio',
};

export default async function EjercicioPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; new?: string }>;
}) {
  const params = await searchParams;
  return <FitnessWorkspace initialTab={params.tab} initialAction={params.new} />;
}
