import type { Metadata } from 'next';
import { NutritionWorkspace } from '@/modules/nutrition';

export const metadata: Metadata = {
  title: 'Nutrición',
};

export default async function NutricionPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; new?: string }>;
}) {
  const params = await searchParams;
  return <NutritionWorkspace initialTab={params.tab} initialAction={params.new} />;
}
