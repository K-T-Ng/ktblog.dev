import { Skeleton } from "./ui/skeleton";

export function ProjectGridSkeleton({ count }: { count: number }) {
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">Loading projects…</span>
      <ul
        className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2"
        aria-hidden="true"
      >
        {Array.from({ length: count }, (_, index) => (
          <li key={index} className="space-y-3 rounded-xl border p-4">
            <Skeleton className="h-6 w-1/2 motion-reduce:animate-none" />
            <Skeleton className="h-4 w-full motion-reduce:animate-none" />
            <Skeleton className="h-4 w-5/6 motion-reduce:animate-none" />
            <div className="flex gap-2">
              <Skeleton className="h-5 w-16 motion-reduce:animate-none" />
              <Skeleton className="h-5 w-20 motion-reduce:animate-none" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
