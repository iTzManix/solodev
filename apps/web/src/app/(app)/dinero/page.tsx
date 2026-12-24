import { Suspense } from 'react';
import type { Metadata } from 'next';
import { MoneyWorkspace } from '@/modules/money';
import DineroLoading from '@/app/(app)/dinero/loading';

export const metadata: Metadata = {
  title: 'Dinero',
};

export default function DineroPage() {
  return (
    <Suspense fallback={<DineroLoading />}>
      <MoneyWorkspace />
    </Suspense>
  );
}
