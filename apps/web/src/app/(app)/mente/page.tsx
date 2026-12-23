import type { Metadata } from 'next';
import { MindWorkspace } from '@/modules/mind';

export const metadata: Metadata = {
  title: 'Mente',
};

export default async function MentePage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; new?: string }>;
}) {
  const params = await searchParams;
  return <MindWorkspace initialTab={params.tab} initialAction={params.new} />;
}
