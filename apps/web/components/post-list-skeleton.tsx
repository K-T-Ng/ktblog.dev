import { Skeleton } from "./ui/skeleton";

export function PostListSkeleton({ count }: { count: number }) {
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">Loading posts…</span>
      <ul className="mt-6 divide-y border-y" aria-hidden="true">
        {Array.from({ length: count }, (_, index) => (
          <li key={index} className="space-y-3 py-6">
            <Skeleton className="h-4 w-24 motion-reduce:animate-none" />
            <Skeleton className="h-6 w-2/3 motion-reduce:animate-none" />
            <Skeleton className="h-4 w-full motion-reduce:animate-none" />
          </li>
        ))}
      </ul>
    </div>
  );
}
