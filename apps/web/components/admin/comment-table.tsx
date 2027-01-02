import Link from "next/link";

import { DeleteComment } from "@/components/comments/delete-comment";
import { DateLabel } from "@/components/date-label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { AdminComment } from "@/lib/api/admin";
import { initials } from "@/lib/initials";
import { PROVIDER_NAMES } from "@/lib/provider-names";

import { BanDialog } from "./ban-dialog";
import { stackedCell, stackedDateCell, stackedRow } from "./stacked-table";

/** `path` is where this table is shown, for the way back after signing in. */
export function CommentTable({
  comments,
  path,
  userId,
}: {
  comments: AdminComment[];
  path: string;
  userId: number;
}) {
  return (
    <Table role="table" className="max-sm:block">
      <TableHeader role="rowgroup" className="max-sm:sr-only">
        <TableRow role="row">
          <TableHead role="columnheader">Comment</TableHead>
          <TableHead role="columnheader">Commenter</TableHead>
          <TableHead role="columnheader">Date</TableHead>
          <TableHead role="columnheader">
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody role="rowgroup" className="max-sm:block">
        {comments.map(({ id, body, createdAt, editedAt, post, commenter }) => (
          <TableRow key={id} role="row" className={`${stackedRow} align-top`}>
            <TableCell
              role="cell"
              className={`${stackedCell} whitespace-normal`}
            >
              <p className="line-clamp-2 max-w-[46ch] break-words">{body}</p>
              <p className="text-muted-foreground mt-1 flex flex-wrap items-center gap-x-2 font-mono text-xs">
                <span>
                  on{" "}
                  {post.visible ? (
                    <Link
                      href={`/posts/${post.slug}?through=${id}#comment-${id}`}
                      prefetch={false}
                      className="hover:text-primary underline underline-offset-4"
                    >
                      {post.title}
                    </Link>
                  ) : (
                    post.title
                  )}
                </span>
                {post.visible ? null : (
                  <Badge variant="outline">Post hidden</Badge>
                )}
              </p>
            </TableCell>
            <TableCell role="cell" className={stackedCell}>
              <span className="flex flex-wrap items-center gap-2">
                <Avatar size="sm">
                  {commenter.avatarUrl ? (
                    <AvatarImage src={commenter.avatarUrl} alt="" />
                  ) : null}
                  <AvatarFallback aria-hidden="true">
                    {initials(commenter.displayName)}
                  </AvatarFallback>
                </Avatar>
                <span className="break-all">{commenter.displayName}</span>
                {commenter.admin ? <Badge>Author</Badge> : null}
                {commenter.banned ? (
                  <Badge variant="destructive">Banned</Badge>
                ) : null}
              </span>
              <span className="text-muted-foreground font-mono text-xs">
                via {PROVIDER_NAMES[commenter.provider]}
              </span>
            </TableCell>
            <TableCell role="cell" className={stackedDateCell}>
              <DateLabel isoDate={createdAt} />
              {editedAt ? <span className="block text-xs">edited</span> : null}
            </TableCell>
            <TableCell role="cell" className={stackedCell}>
              <span className="flex flex-wrap gap-1 sm:justify-end">
                {/* The API does not delete comments of a hidden post. */}
                {post.visible ? (
                  <DeleteComment
                    returnPath={path}
                    commentId={id}
                    commenterName={commenter.displayName}
                    mine={commenter.userId === userId}
                  />
                ) : null}
                {commenter.admin || commenter.banned ? null : (
                  <BanDialog
                    userId={commenter.userId}
                    name={commenter.displayName}
                    returnPath={path}
                  />
                )}
              </span>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
