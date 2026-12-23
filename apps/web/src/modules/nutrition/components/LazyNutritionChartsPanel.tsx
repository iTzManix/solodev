'use client';

import dynamic from 'next/dynamic';
import { Skeleton } from '@/shared/ui/Skeleton';

export const LazyNutritionChartsPanel = dynamic(
  () =>
    import('@/modules/nutrition/components/NutritionChartsPanel').then((mod) => ({
      default: mod.NutritionChartsPanel,
    })),
  {
    ssr: false,
    loading: () => (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Skeleton variant="chart" className="h-[260px]" />
        <Skeleton variant="chart" className="h-[260px]" />
        <Skeleton variant="chart" className="h-[260px]" />
      </div>
    ),
  },
);
