"use client";

import { Reply } from "lucide-react";
import { useRef } from "react";
import { flushSync } from "react-dom";

import { Button } from "@/components/ui/button";
import { useCommentDraft } from "@/lib/comment-draft";

import { CommentComposer } from "./comment-composer";

/** What a reader may do with one comment, and the box that doing it opens. */
export function CommentActions({
  slug,
  commentId,
  commenterName,
  name,
}: {
  slug: string;
  commentId: number;
  commenterName: string;
  name: string | null;
}) {
  // A reply box is open as long as it has a draft, so an unsent one reappears.
  const [draft, setDraft] = useCommentDraft(slug, commentId);
  const replyRef = useRef<HTMLButtonElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);

  return (
    <>
      <div className="mt-1 -ml-2">
        <Button
          ref={replyRef}
          variant="ghost"
          size="xs"
          className="text-muted-foreground"
          aria-label={`Reply to ${commenterName}`}
          aria-expanded={draft !== null}
          onClick={() => {
            // The box has to exist before it can take the focus.
            flushSync(() => setDraft(draft ?? ""));
            boxRef.current?.focus();
          }}
        >
          <Reply aria-hidden="true" />
          Reply
        </Button>
      </div>
      {draft !== null ? (
        <div className="mt-3">
          <CommentComposer
            slug={slug}
            name={name}
            replyToId={commentId}
            textRef={boxRef}
            onCancel={() => {
              setDraft(null);
              // Cancel goes away with the box, and would take the focus along.
              replyRef.current?.focus();
            }}
          />
        </div>
      ) : null}
    </>
  );
}
