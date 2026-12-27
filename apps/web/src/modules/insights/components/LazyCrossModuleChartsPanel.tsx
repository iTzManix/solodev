'use client';

import dynamic from 'next/dynamic';
import { Skeleton } from '@/shared/ui/Skeleton';

export const LazyCrossModuleChartsPanel = dynamic(
  () =>
    import('@/modules/insights/components/CrossModuleChartsPanel').then((mod) => ({
      default: mod.CrossModuleChartsPanel,
    })),
  {
    ssr: false,
    loading: () => (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Skeleton variant="chart" className="h-[310px]" />
        <Skeleton variant="chart" className="h-[310px]" />
        <Skeleton variant="chart" className="h-[310px]" />
        <Skeleton variant="chart" className="h-[310px]" />
      </div>
    ),
  },
);
