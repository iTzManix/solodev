'use client';

import dynamic from 'next/dynamic';
import { Skeleton } from '@/shared/ui/Skeleton';

export const LazyMarkdownEditor = dynamic(
  () =>
    import('@/modules/mind/components/MarkdownEditor').then((mod) => ({
      default: mod.MarkdownEditor,
    })),
  {
    ssr: false,
    loading: () => <Skeleton variant="card" className="h-[240px]" />,
  },
);
