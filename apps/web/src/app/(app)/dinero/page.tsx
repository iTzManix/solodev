import type { Metadata } from 'next';
import { MoneyWorkspace } from '@/modules/money';

export const metadata: Metadata = {
  title: 'Dinero',
};

export default async function DineroPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; new?: string; amount?: string; desc?: string }>;
}) {
  const params = await searchParams;
  return (
    <MoneyWorkspace
      initialTab={params.tab}
      initialAction={params.new}
      prefillAmount={params.amount ?? ''}
      prefillDesc={params.desc ?? ''}
    />
  );
}
