import { Skeleton } from '@/shared/ui/Skeleton';

export default function HoyLoading() {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2 pb-5 border-b border-border-subtle">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-7 w-64" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Skeleton variant="card" />
        <Skeleton variant="card" />
        <Skeleton variant="card" />
      </div>
      <Skeleton variant="card" className="h-36" />
    </div>
  );
}
