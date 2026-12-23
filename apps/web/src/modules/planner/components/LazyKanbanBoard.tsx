'use client';

import dynamic from 'next/dynamic';
import { Skeleton } from '@/shared/ui/Skeleton';

export const LazyKanbanBoard = dynamic(
  () =>
    import('@/modules/planner/components/KanbanBoard').then((mod) => ({
      default: mod.KanbanBoard,
    })),
  {
    ssr: false,
    loading: () => (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Skeleton variant="card" className="h-64" />
        <Skeleton variant="card" className="h-64" />
        <Skeleton variant="card" className="h-64" />
      </div>
    ),
  },
);
