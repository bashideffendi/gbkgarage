import { Skeleton } from "@/components/ui/skeleton";

export default function BookingLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Memuat booking">
      <div className="flex items-end justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-6 w-28" />
          <Skeleton className="h-4 w-56" />
        </div>
        <Skeleton className="h-8 w-32" />
      </div>
      <Skeleton className="h-8 w-64" />
      <div className="divide-y rounded-md border">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex gap-4 p-3">
            <Skeleton className="h-10 w-14" />
            <Skeleton className="h-10 flex-1" />
          </div>
        ))}
      </div>
    </div>
  );
}
