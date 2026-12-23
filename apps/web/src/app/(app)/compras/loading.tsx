import { Skeleton } from '@/shared/ui/Skeleton';

export default function ComprasLoading() {
  return (
    <div className="flex flex-col gap-5 max-w-[820px]">
      <div className="flex flex-col gap-3 pb-4 border-b border-border-subtle">
        <Skeleton className="h-7 w-36" />
        <Skeleton className="h-9 w-72" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Skeleton variant="card" className="h-20" />
        <Skeleton variant="card" className="h-20" />
        <Skeleton variant="card" className="h-20" />
      </div>
      <Skeleton variant="card" className="h-72" />
    </div>
  );
}
