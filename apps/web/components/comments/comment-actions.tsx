"use client";

import { Reply } from "lucide-react";
import { useState } from "react";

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
  const [asked, setAsked] = useState(false);

  return (
    <>
      <div className="mt-1 -ml-2">
        <Button
          variant="ghost"
          size="xs"
          className="text-muted-foreground"
          aria-label={`Reply to ${commenterName}`}
          aria-expanded={draft !== null}
          onClick={() => {
            setAsked(true);
            setDraft(draft ?? "");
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
            autoFocus={asked}
            onCancel={() => {
              setAsked(false);
              setDraft(null);
            }}
          />
        </div>
      ) : null}
    </>
  );
}
