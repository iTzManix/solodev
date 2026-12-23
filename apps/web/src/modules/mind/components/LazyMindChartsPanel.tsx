'use client';

import dynamic from 'next/dynamic';
import { Skeleton } from '@/shared/ui/Skeleton';

export const LazyMindChartsPanel = dynamic(
  () =>
    import('@/modules/mind/components/MindChartsPanel').then((mod) => ({
      default: mod.MindChartsPanel,
    })),
  {
    ssr: false,
    loading: () => (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Skeleton variant="chart" className="h-[290px]" />
        <Skeleton variant="chart" className="h-[290px]" />
      </div>
    ),
  },
);
