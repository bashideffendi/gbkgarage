import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Memuat pengaturan">
      <Skeleton className="h-7 w-40" />
      <Skeleton className="h-9 w-full max-w-md" />
      <Skeleton className="h-8 w-full max-w-xl" />
      <Skeleton className="h-96" />
    </div>
  );
}
