import { RowSkeletons, Skeleton } from '@/components/skeleton';

export default function Loading() {
  return (
    <div className="space-y-4 px-4 py-4" aria-busy>
      <Skeleton className="h-28 w-full" />
      <RowSkeletons count={5} />
    </div>
  );
}
