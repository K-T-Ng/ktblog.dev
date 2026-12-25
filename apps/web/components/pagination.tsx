import Link from "next/link";
import { buttonVariants } from "./ui/button";

type PaginationProps = {
  page: number;
  totalPages: number;
  basePath: string;
  /** For lists that are not ordered by date. */
  labels?: { previous: string; next: string };
};

function pageHref(basePath: string, page: number): string {
  return page === 0 ? basePath : `${basePath}?page=${page}`;
}

const dimmed = "text-muted-foreground/50";

export function Pagination({
  page,
  totalPages,
  basePath,
  labels = { previous: "Newer", next: "Older" },
}: PaginationProps) {
  if (totalPages <= 1) {
    return null;
  }

  return (
    <nav
      aria-label="Pagination"
      className="mt-8 flex items-center justify-between gap-2 font-mono text-sm"
    >
      {page > 0 ? (
        <Link
          href={pageHref(basePath, page - 1)}
          rel="prev"
          className={buttonVariants({ variant: "outline" })}
        >
          ← {labels.previous}
        </Link>
      ) : (
        <span className={dimmed} aria-hidden="true">
          ← {labels.previous}
        </span>
      )}
      <span className="text-muted-foreground">
        page {page + 1} / {totalPages}
      </span>
      {page < totalPages - 1 ? (
        <Link
          href={pageHref(basePath, page + 1)}
          rel="next"
          className={buttonVariants({ variant: "outline" })}
        >
          {labels.next} →
        </Link>
      ) : (
        <span className={dimmed} aria-hidden="true">
          {labels.next} →
        </span>
      )}
    </nav>
  );
}
