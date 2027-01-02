import Link from "next/link";
import type { ComponentProps } from "react";

import { DateLabel } from "@/components/date-label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import type { PostComment } from "@/lib/api/comments";
import { initials } from "@/lib/initials";
import { cn } from "@/lib/utils";

import { CommentActions } from "./comment-actions";

/** One comment, or the placeholder of a deleted one. `html` is its rendered body. */
export function CommentItem({
  slug,
  comment,
  html,
  reply = false,
  actions,
}: {
  slug: string;
  comment: PostComment;
  html: string;
  reply?: boolean;
  /** Left out for a reader who may do nothing with this comment. */
  actions?: Omit<ComponentProps<typeof CommentActions>, "children"> | null;
}) {
  const { id, commenter, createdAt, editedAt, replyingTo } = comment;
  const text = (
    <div
      className="comment-body prose prose-sm dark:prose-invert mt-1 max-w-none break-words"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );

  return (
    <div
      id={`comment-${id}`}
      className="data-target:bg-line-highlight flex scroll-mt-24 gap-3 rounded-md p-2"
    >
      {commenter ? (
        <>
          <Avatar className={cn(reply ? "size-7" : "size-9")}>
            {commenter.avatarUrl ? (
              <AvatarImage src={commenter.avatarUrl} alt="" />
            ) : null}
            <AvatarFallback aria-hidden="true">
              {initials(commenter.displayName)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
              <span className="font-medium break-all">
                {commenter.displayName}
              </span>
              {commenter.admin ? <Badge>Author</Badge> : null}
              <Link
                href={`/posts/${slug}?through=${id}#comment-${id}`}
                prefetch={false}
                className="hover:underline"
              >
                <DateLabel isoDate={createdAt} />
              </Link>
              {editedAt ? (
                <span className="text-muted-foreground font-mono">edited</span>
              ) : null}
            </div>
            {replyingTo ? (
              <p className="text-muted-foreground mt-1 text-xs">
                replying to {replyingTo}
              </p>
            ) : null}
            {actions ? (
              <CommentActions {...actions}>{text}</CommentActions>
            ) : (
              text
            )}
          </div>
        </>
      ) : (
        <p className="text-muted-foreground text-sm italic">Comment deleted</p>
      )}
    </div>
  );
}
