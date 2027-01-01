import { Skeleton } from "@/components/ui/skeleton";

export function CommentsSkeleton() {
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">Loading comments…</span>
      <ul className="divide-y" aria-hidden="true">
        {[0, 1, 2].map((index) => (
          <li key={index} className="flex gap-3 py-4">
            <Skeleton className="size-9 rounded-full motion-reduce:animate-none" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-40 motion-reduce:animate-none" />
              <Skeleton className="h-4 w-full motion-reduce:animate-none" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
