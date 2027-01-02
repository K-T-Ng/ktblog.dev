"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useEffectEvent,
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
const PAUSED = "Comments are paused. Your text is kept.";
const BANNED = "You can't comment on this site. Your text is kept.";
const SAVE_FAILED =
  "Could not save your change. Your text is still here, please try again.";

async function editFailureMessage(response: Response): Promise<string> {
  try {
    const problem: Problem = await response.json();
    if (problem.code === "rate_limited" && problem.retryAfterSeconds != null) {
      // Edits are seconds apart, which `waitText` would round up to a minute.
      const seconds = problem.retryAfterSeconds;
      return `This comment was edited a moment ago. You can save again in ${seconds} second${seconds === 1 ? "" : "s"}. Your text is kept.`;
    }
    if (problem.code === "comments_paused") return PAUSED;
    if (problem.code === "user_banned") return BANNED;
    if (problem.code === "comment_not_found") {
      return "This comment has been deleted. Your text is kept.";
    }
  } catch {
    // Not an answer of the API; the general message covers it.
  }
  return SAVE_FAILED;
}

async function failureMessage(response: Response): Promise<string> {
  try {
    const problem: Problem = await response.json();
    if (problem.code === "rate_limited" && problem.retryAfterSeconds != null) {
      return `You can comment again in ${waitText(problem.retryAfterSeconds)}. Your text is kept.`;
    }
    if (problem.code === "comments_paused") return PAUSED;
    if (problem.code === "user_banned") return BANNED;
    if (problem.code === "comment_not_found") {
      return "The comment you are replying to has been deleted. Your text is kept.";
    }
  } catch {
    // Not an answer of the API; the general message covers it.
  }
  return SEND_FAILED;
}

/**
 * Writes a new comment, with `replyToId` a reply to that comment, or with
 * `editing` a new text for a comment.
 */
export function CommentComposer({
  slug,
  name,
  replyToId,
  editing,
  textRef,
  onCancel,
  onSaved,
}: {
  slug: string;
  name: string | null;
  replyToId?: number;
  editing?: { commentId: number; source: string };
  textRef?: Ref<HTMLTextAreaElement>;
  onCancel?: () => void;
  /** Called once the saved text of an edit is on the page. */
  onSaved?: () => void;
}) {
  const router = useRouter();
  const textId = useId();
  const [draft, setDraft] = useCommentDraft(
    slug,
    editing ? `edit-${editing.commentId}` : replyToId,
  );
  const [pending, startTransition] = useTransition();
  const [failure, setFailure] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const reply = replyToId !== undefined;
  const text = draft ?? editing?.source ?? "";
  const label = editing
    ? "Edit your comment"
    : reply
      ? "Your reply"
      : "Your comment";
  const verb = editing ? "Save" : reply ? "Reply" : "Comment";

  // `saved` is set together with the refresh, so the box stays until the new
  // text can take its place.
  const finishEdit = useEffectEvent(() => onSaved?.());
  useEffect(() => {
    if (saved) finishEdit();
  }, [saved]);

  // Where sign-in comes back to: far enough down the list to show this box.
  const target = editing?.commentId ?? replyToId;
  const returnPath =
    target === undefined
      ? `/posts/${slug}#comments`
      : `/posts/${slug}?through=${target}#comment-${target}`;

  async function post() {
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
  }

  async function save(commentId: number) {
    const response = await apiMutation(`/api/comments/${commentId}`, {
      method: "PUT",
      body: { body: text },
    });
    if (response.status === 401) {
      router.push(`/login?next=${encodeURIComponent(returnPath)}`);
    } else if (response.ok) {
      startTransition(() => {
        setSaved(true);
        router.refresh();
      });
    } else {
      setFailure(await editFailureMessage(response));
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (pending || !text.trim()) return;
    setFailure(null);
    startTransition(async () => {
      try {
        await (editing ? save(editing.commentId) : post());
      } catch {
        setFailure(editing ? SAVE_FAILED : SEND_FAILED);
      }
    });
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <label htmlFor={textId} className="sr-only">
        {label}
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
          {name && !editing ? (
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
          {pending ? (editing ? "Saving…" : "Sending…") : verb}
        </Button>
      </div>
    </form>
  );
}
