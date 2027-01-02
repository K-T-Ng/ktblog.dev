"use client";

import { useRouter } from "next/navigation";
import {
  useId,
  useState,
  useTransition,
  type FormEvent,
  type Ref,
} from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { apiMutation } from "@/lib/api/mutation";
import type { Problem } from "@/lib/api/problem";
import type { components } from "@/lib/api/schema";
import { useCommentDraft } from "@/lib/comment-draft";
import { waitText } from "@/lib/comment-wait";

const MAX_LENGTH = 2000;
const COUNT_FROM = 1800;
const SEND_FAILED =
  "Could not send your comment. Your text is still here, please try again.";

async function failureMessage(response: Response): Promise<string> {
  try {
    const problem: Problem = await response.json();
    if (problem.code === "rate_limited" && problem.retryAfterSeconds != null) {
      return `You can comment again in ${waitText(problem.retryAfterSeconds)}. Your text is kept.`;
    }
    if (problem.code === "comment_not_found") {
      return "The comment you are replying to has been deleted. Your text is kept.";
    }
  } catch {
    // Not an answer of the API; the general message covers it.
  }
  return SEND_FAILED;
}

/** Writes a new comment, or with `replyToId` a reply to that comment. */
export function CommentComposer({
  slug,
  name,
  replyToId,
  textRef,
  onCancel,
}: {
  slug: string;
  name: string | null;
  replyToId?: number;
  textRef?: Ref<HTMLTextAreaElement>;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const textId = useId();
  const [draft, setDraft] = useCommentDraft(slug, replyToId);
  const [pending, startTransition] = useTransition();
  const [failure, setFailure] = useState<string | null>(null);
  const reply = replyToId !== undefined;
  const text = draft ?? "";

  // Where sign-in comes back to: far enough down the list to show the reply box.
  const returnPath = reply
    ? `/posts/${slug}?through=${replyToId}#comment-${replyToId}`
    : `/posts/${slug}#comments`;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (pending || !text.trim()) return;
    setFailure(null);
    startTransition(async () => {
      try {
        const response = await apiMutation(
          `/api/posts/${encodeURIComponent(slug)}/comments`,
          { method: "POST", body: { body: text, replyToId } },
        );
        if (response.status === 401) {
          router.push(`/login?next=${encodeURIComponent(returnPath)}`);
        } else if (response.ok) {
          const { id }: components["schemas"]["CreatedCommentResponse"] =
            await response.json();
          setDraft(null);
          router.push(`/posts/${slug}?through=${id}#comment-${id}`);
        } else {
          setFailure(await failureMessage(response));
        }
      } catch {
        setFailure(SEND_FAILED);
      }
    });
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <label htmlFor={textId} className="sr-only">
        {reply ? "Your reply" : "Your comment"}
      </label>
      <Textarea
        id={textId}
        value={text}
        onChange={(event) => setDraft(event.target.value)}
        readOnly={pending}
        ref={textRef}
        maxLength={MAX_LENGTH}
        rows={reply ? 2 : 3}
        placeholder={
          reply ? "Write a reply…" : "Share a thought or a question…"
        }
      />
      {failure ? (
        <p role="alert" className="text-destructive text-sm">
          {failure}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="text-muted-foreground mr-auto text-xs">
          {name ? (
            <>
              Commenting publicly as{" "}
              <strong className="text-foreground">{name}</strong> ·{" "}
            </>
          ) : null}
          Markdown supported
          {text.length >= COUNT_FROM
            ? ` · ${text.length.toLocaleString("en-US")} / ${MAX_LENGTH.toLocaleString("en-US")}`
            : null}
        </p>
        {onCancel ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={pending}
            onClick={onCancel}
          >
            Cancel
          </Button>
        ) : null}
        <Button type="submit" size="sm" disabled={pending || !text.trim()}>
          {pending ? "Sending…" : reply ? "Reply" : "Comment"}
        </Button>
      </div>
    </form>
  );
}
