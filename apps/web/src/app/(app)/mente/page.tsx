import { Suspense } from 'react';
import type { Metadata } from 'next';
import { MindWorkspace } from '@/modules/mind';
import MenteLoading from '@/app/(app)/mente/loading';

export const metadata: Metadata = {
  title: 'Mente',
};

export default function MentePage() {
  return (
    <Suspense fallback={<MenteLoading />}>
      <MindWorkspace />
    </Suspense>
  );
}
