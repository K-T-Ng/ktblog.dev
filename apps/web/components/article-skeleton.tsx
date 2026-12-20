import { Skeleton } from "./ui/skeleton";

export function ArticleSkeleton() {
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">Loading post…</span>
      <div className="max-w-[70ch] space-y-4" aria-hidden="true">
        <Skeleton className="h-4 w-32 motion-reduce:animate-none" />
        <Skeleton className="h-9 w-3/4 motion-reduce:animate-none" />
        <div className="space-y-3 pt-6">
          <Skeleton className="h-4 w-full motion-reduce:animate-none" />
          <Skeleton className="h-4 w-full motion-reduce:animate-none" />
          <Skeleton className="h-4 w-2/3 motion-reduce:animate-none" />
        </div>
        <Skeleton className="h-32 w-full motion-reduce:animate-none" />
      </div>
    </div>
  );
}
