import Link from "next/link";
import { buttonVariants } from "./ui/button";

type PaginationProps = {
  page: number;
  totalPages: number;
  basePath: string;
};

function pageHref(basePath: string, page: number): string {
  return page === 0 ? basePath : `${basePath}?page=${page}`;
}

const dimmed = "text-muted-foreground/50";

export function Pagination({ page, totalPages, basePath }: PaginationProps) {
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
          ← Newer
        </Link>
      ) : (
        <span className={dimmed} aria-hidden="true">
          ← Newer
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
          Older →
        </Link>
      ) : (
        <span className={dimmed} aria-hidden="true">
          Older →
        </span>
      )}
    </nav>
  );
}
