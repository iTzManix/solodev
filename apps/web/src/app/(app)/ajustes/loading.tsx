import { Skeleton } from '@/shared/ui/Skeleton';

export default function AjustesLoading() {
  return (
    <div className="flex flex-col gap-5 max-w-[780px]">
      <div className="flex flex-col gap-2 pb-4 border-b border-border-subtle">
        <Skeleton className="h-7 w-32" />
        <Skeleton className="h-4 w-72" />
      </div>
      <Skeleton variant="card" className="h-56" />
      <Skeleton variant="card" className="h-72" />
    </div>
  );
}
