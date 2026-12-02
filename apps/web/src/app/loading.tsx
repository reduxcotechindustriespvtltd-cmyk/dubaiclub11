import { SectionSkeleton, Skeleton } from '@/components/skeleton';

/** The lobby's own shape, shown while the page itself is still arriving. */
export default function LobbyLoading() {
  return (
    <div className="space-y-4 pb-4" aria-busy>
      <Skeleton className="h-9 w-full rounded-none" />
      <Skeleton className="mx-4 h-32" />
      <div className="grid grid-cols-2 gap-3 px-4">
        <Skeleton className="h-14" />
        <Skeleton className="h-14" />
      </div>
      <SectionSkeleton tiles={2} />
      <SectionSkeleton />
    </div>
  );
}
