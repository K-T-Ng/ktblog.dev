import { Skeleton } from "@/components/ui/skeleton";

export function AboutSkeleton() {
  return (
    <div role="status" aria-label="Loading the About page…" className="mt-6">
      <Skeleton className="h-6 w-full" />
      <Skeleton className="mt-4 h-6 w-2/3" />
      <Skeleton className="mt-8 h-40 w-full" />
    </div>
  );
}
