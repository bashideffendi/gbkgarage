import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-10 w-48" />
      <div className="grid auto-cols-[minmax(260px,1fr)] grid-flow-col gap-3 overflow-hidden">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-[60svh]" />
        ))}
      </div>
    </div>
  );
}
