import { cn } from '@/shared/lib/cn';

type SkeletonVariant = 'line' | 'card' | 'row' | 'block' | 'chart';

const VARIANT_CLASSES: Record<SkeletonVariant, string> = {
  line: 'h-4 w-full rounded-xs',
  row: 'h-11 w-full rounded-sm',
  card: 'h-32 w-full rounded-md',
  block: 'h-20 w-full rounded-md',
  chart: 'h-60 w-full rounded-md',
};

export function Skeleton({
  variant = 'line',
  className,
}: {
  variant?: SkeletonVariant;
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={cn('skeleton-shimmer', VARIANT_CLASSES[variant], className)}
    />
  );
}
