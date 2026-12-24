import Link from "next/link";

import { DateLabel } from "@/components/date-label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { AdminPostSummary } from "@/lib/api/admin";
import { PostStatus } from "./post-status";

// Below 640px each row stacks into a block. The explicit roles keep the table
// semantics that some browsers drop once `display` changes.
const row = "max-sm:flex max-sm:flex-col max-sm:gap-1 max-sm:py-3";
const cell = "max-sm:p-0";
const dateCell = `${cell} text-muted-foreground font-mono text-sm`;

function ColumnLabel({ children }: { children: string }) {
  return <span className="sm:hidden">{children} </span>;
}

export function PostTable({ posts }: { posts: AdminPostSummary[] }) {
  return (
    <Table role="table" className="max-sm:block">
      <TableHeader role="rowgroup" className="max-sm:sr-only">
        <TableRow role="row">
          <TableHead role="columnheader">Title</TableHead>
          <TableHead role="columnheader">Status</TableHead>
          <TableHead role="columnheader">Published</TableHead>
          <TableHead role="columnheader">Last change</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody role="rowgroup" className="max-sm:block">
        {posts.map((post) => (
          <TableRow key={post.id} role="row" className={row}>
            <TableCell role="cell" className={`${cell} whitespace-normal`}>
              <Link
                href={`/admin/posts/${post.id}`}
                className="font-heading hover:text-primary font-bold"
              >
                {post.title || "Untitled"}
              </Link>
            </TableCell>
            <TableCell role="cell" className={cell}>
              <PostStatus status={post.status} />
            </TableCell>
            <TableCell role="cell" className={dateCell}>
              <ColumnLabel>published</ColumnLabel>
              {post.publishedAt ? (
                <DateLabel isoDate={post.publishedAt} />
              ) : (
                "—"
              )}
            </TableCell>
            <TableCell role="cell" className={dateCell}>
              <ColumnLabel>changed</ColumnLabel>
              <DateLabel isoDate={post.changedAt} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
