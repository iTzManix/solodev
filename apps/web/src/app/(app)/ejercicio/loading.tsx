import { Skeleton } from '@/shared/ui/Skeleton';

export default function EjercicioLoading() {
  return (
    <div className="flex flex-col gap-5">
      <Skeleton className="h-8 w-52" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Skeleton variant="card" className="h-24" />
        <Skeleton variant="card" className="h-24" />
        <Skeleton variant="card" className="h-24" />
        <Skeleton variant="card" className="h-24" />
      </div>
      <Skeleton variant="card" className="h-64" />
    </div>
  );
}
