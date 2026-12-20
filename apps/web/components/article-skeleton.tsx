import { Skeleton } from "./ui/skeleton";

const pulse = "motion-reduce:animate-none";

export function ArticleSkeleton() {
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">Loading post…</span>
      <div className="max-w-[70ch] space-y-4" aria-hidden="true">
        <Skeleton className={`h-4 w-40 ${pulse}`} />
        <Skeleton className={`h-12 w-full ${pulse}`} />
        <Skeleton className={`h-12 w-2/3 ${pulse}`} />
        <div className="space-y-3 pt-6">
          <Skeleton className={`h-4 w-full ${pulse}`} />
          <Skeleton className={`h-4 w-full ${pulse}`} />
          <Skeleton className={`h-4 w-3/4 ${pulse}`} />
        </div>
        <Skeleton className={`h-40 w-full ${pulse}`} />
      </div>
    </div>
  );
}
