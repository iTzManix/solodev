'use client';

import dynamic from 'next/dynamic';
import { Skeleton } from '@/shared/ui/Skeleton';

export const LazyBooksKanban = dynamic(
  () =>
    import('@/modules/mind/components/BooksKanban').then((mod) => ({
      default: mod.BooksKanban,
    })),
  {
    ssr: false,
    loading: () => (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        <Skeleton variant="card" className="h-56" />
        <Skeleton variant="card" className="h-56" />
        <Skeleton variant="card" className="h-56" />
        <Skeleton variant="card" className="h-56" />
      </div>
    ),
  },
);
