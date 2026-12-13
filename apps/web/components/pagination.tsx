import Link from "next/link";

type PaginationProps = {
  page: number;
  totalPages: number;
  basePath: string;
};

function pageHref(basePath: string, page: number): string {
  return page === 0 ? basePath : `${basePath}?page=${page}`;
}

export function Pagination({ page, totalPages, basePath }: PaginationProps) {
  if (totalPages <= 1) {
    return null;
  }

  return (
    <nav
      aria-label="Pagination"
      className="mt-8 flex items-center justify-between text-sm"
    >
      {page > 0 ? (
        <Link
          href={pageHref(basePath, page - 1)}
          rel="prev"
          className="hover:underline"
        >
          Newer posts
        </Link>
      ) : (
        <span />
      )}
      <span className="text-muted-foreground">
        Page {page + 1} of {totalPages}
      </span>
      {page < totalPages - 1 ? (
        <Link
          href={pageHref(basePath, page + 1)}
          rel="next"
          className="hover:underline"
        >
          Older posts
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
