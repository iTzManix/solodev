import { Skeleton } from '@/shared/ui/Skeleton';

export default function ResumenLoading() {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2 pb-5 border-b border-border-subtle">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-7 w-64" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Skeleton variant="card" className="h-24" />
        <Skeleton variant="card" className="h-24" />
        <Skeleton variant="card" className="h-24" />
        <Skeleton variant="card" className="h-24" />
        <Skeleton variant="card" className="h-24" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Skeleton variant="card" className="h-60" />
        <Skeleton variant="card" className="h-60" />
      </div>
    </div>
  );
}
