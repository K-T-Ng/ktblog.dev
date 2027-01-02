import Link from "next/link";
import { Suspense } from "react";

import { EmptyState } from "@/components/empty-state";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { fetchCommentThreads, type PostComment } from "@/lib/api/comments";
import { fetchEngagement } from "@/lib/api/engagement";
import { getCurrentUser } from "@/lib/auth/current-user";
import { renderComment } from "@/lib/comment-markdown";
import { parseItemId } from "@/lib/item-id";

import { CommentComposer } from "./comment-composer";
import { CommentItem } from "./comment-item";
import { CommentTarget } from "./comment-target";
import { CommentsSkeleton } from "./comments-skeleton";
import { RetryButton } from "./retry-button";

type SearchParams = PageProps<"/posts/[slug]">["searchParams"];

export async function CommentCount({ slug }: { slug: string }) {
  const engagement = await fetchEngagement(slug);
  if (!engagement) return null;

  return (
    <span className="text-muted-foreground font-mono text-base font-normal">
      {engagement.commentCount}
    </span>
  );
}

export async function CommentThreads({
  slug,
  searchParams,
}: {
  slug: string;
  searchParams: SearchParams;
}) {
  const { through } = await searchParams;
  const shownThrough =
    typeof through === "string" ? parseItemId(through) : null;
  const [threadWindow, engagement, user] = await Promise.all([
    fetchCommentThreads(slug, shownThrough),
    fetchEngagement(slug),
    getCurrentUser(),
  ]);

  if (!threadWindow) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
        <p>Comments could not be loaded.</p>
        <RetryButton />
      </div>
    );
  }
  const canComment = engagement?.commenting === "allowed";
  const name = user?.displayName ?? null;

  // What the reader may do with one comment; null for nothing at all.
  const actionsOn = ({ id, body, commenter, mine }: PostComment) => {
    const canDelete = mine || (user?.admin ?? false);
    if (!commenter || (!canComment && !canDelete)) return null;
    return {
      slug,
      commentId: id,
      commenterName: commenter.displayName,
      name,
      mine,
      source: mine && canComment ? (body ?? null) : null,
      canReply: canComment,
      canDelete,
      // The API names the user to the admin only.
      ban:
        commenter.userId != null && !commenter.admin
          ? { userId: commenter.userId, banned: commenter.banned === true }
          : null,
    };
  };

  const item = async (comment: PostComment, reply?: boolean) => (
    <li key={comment.id}>
      <CommentItem
        slug={slug}
        comment={comment}
        html={await renderComment(comment.body ?? "")}
        reply={reply}
        actions={actionsOn(comment)}
      />
    </li>
  );
  const threads = await Promise.all(
    threadWindow.threads.map(async ({ comment, replies }) => (
      <li key={comment.id} className="py-2">
        <ul>
          {await item(comment)}
          {replies.length > 0 ? (
            <li>
              <ul className="ml-6 border-l pl-3">
                {await Promise.all(replies.map((reply) => item(reply, true)))}
              </ul>
            </li>
          ) : null}
        </ul>
      </li>
    )),
  );

  return (
    <>
      {threads.length > 0 ? (
        <ul className="divide-y">{threads}</ul>
      ) : (
        <EmptyState>No comments yet. Be the first.</EmptyState>
      )}
      {threadWindow.nextThrough != null ? (
        <div className="mt-4 text-center">
          <Link
            href={`/posts/${slug}?through=${threadWindow.nextThrough}`}
            scroll={false}
            prefetch={false}
            className={buttonVariants({ variant: "outline" })}
          >
            Load more
          </Link>
        </div>
      ) : null}
      <div className="mt-8">
        {canComment ? <CommentComposer slug={slug} name={name} /> : null}
        {engagement?.commenting === "banned" ? (
          <Alert role="status">
            <AlertDescription>
              You can&apos;t comment on this site.
            </AlertDescription>
          </Alert>
        ) : null}
        {engagement?.commenting === "paused" ? (
          <Alert role="status">
            <AlertDescription>Comments are paused.</AlertDescription>
          </Alert>
        ) : null}
        {engagement?.commenting === "sign_in_required" ? (
          <SignInToComment slug={slug} through={shownThrough} />
        ) : null}
      </div>
      <CommentTarget />
    </>
  );
}

function SignInToComment({
  slug,
  through,
}: {
  slug: string;
  through: number | null;
}) {
  // As many threads as now, so that an unsent reply among them shows again.
  const shown = through === null ? "" : `?through=${through}`;

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed px-4 py-3 text-sm">
      <p className="text-muted-foreground mr-auto">
        Join in with your GitHub or Google sign-in.
      </p>
      <Link
        href={`/login?next=${encodeURIComponent(`/posts/${slug}${shown}#comments`)}`}
        className={buttonVariants()}
      >
        Sign in to comment
      </Link>
    </div>
  );
}

/** The discussion after an article, read for each request. */
export function CommentSection({
  slug,
  searchParams,
}: {
  slug: string;
  searchParams: SearchParams;
}) {
  return (
    <section
      id="comments"
      aria-labelledby="comments-heading"
      className="mt-14 max-w-[70ch] scroll-mt-24"
    >
      <h2
        id="comments-heading"
        className="font-heading mb-4 text-2xl font-bold tracking-tight"
      >
        Comments{" "}
        <Suspense>
          <CommentCount slug={slug} />
        </Suspense>
      </h2>
      <Suspense fallback={<CommentsSkeleton />}>
        <CommentThreads slug={slug} searchParams={searchParams} />
      </Suspense>
    </section>
  );
}
