import { Skeleton } from "@/components/ui/skeleton";

export function AdminListSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      <ul className="divide-y border-y" aria-hidden="true">
        {Array.from({ length: 4 }, (_, index) => (
          <li key={index} className="py-3">
            <Skeleton className="h-5 w-2/3 motion-reduce:animate-none" />
          </li>
        ))}
      </ul>
    </div>
  );
}
