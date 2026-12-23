import { Skeleton } from '@/shared/ui/Skeleton';

export default function PlannerLoading() {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 pb-4 border-b border-border-subtle">
        <Skeleton className="h-7 w-36" />
        <Skeleton className="h-9 w-80" />
      </div>
      <Skeleton variant="card" className="h-[520px]" />
    </div>
  );
}
