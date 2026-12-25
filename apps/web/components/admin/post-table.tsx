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
import {
  ColumnLabel,
  stackedCell,
  stackedDateCell,
  stackedRow,
} from "./stacked-table";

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
          <TableRow key={post.id} role="row" className={stackedRow}>
            <TableCell
              role="cell"
              className={`${stackedCell} whitespace-normal`}
            >
              <Link
                href={`/admin/posts/${post.id}`}
                className="font-heading hover:text-primary font-bold"
              >
                {post.title || "Untitled"}
              </Link>
            </TableCell>
            <TableCell role="cell" className={stackedCell}>
              <PostStatus status={post.status} />
            </TableCell>
            <TableCell role="cell" className={stackedDateCell}>
              <ColumnLabel>published</ColumnLabel>
              {post.publishedAt ? (
                <DateLabel isoDate={post.publishedAt} />
              ) : (
                "—"
              )}
            </TableCell>
            <TableCell role="cell" className={stackedDateCell}>
              <ColumnLabel>changed</ColumnLabel>
              <DateLabel isoDate={post.changedAt} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
