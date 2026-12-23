'use client';

import dynamic from 'next/dynamic';
import { Skeleton } from '@/shared/ui/Skeleton';

export const LazyScheduleCalendar = dynamic(
  () =>
    import('@/modules/planner/components/ScheduleCalendar').then((mod) => ({
      default: mod.ScheduleCalendar,
    })),
  {
    ssr: false,
    loading: () => (
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-9 w-48" />
          <Skeleton className="h-9 w-56" />
        </div>
        <Skeleton variant="card" className="h-[540px]" />
      </div>
    ),
  },
);
