"use client";

import { Pencil, Reply } from "lucide-react";
import { useRef, type ReactNode } from "react";
import { flushSync } from "react-dom";

import { BanDialog } from "@/components/admin/ban-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useCommentDraft } from "@/lib/comment-draft";

import { CommentComposer } from "./comment-composer";
import { DeleteComment } from "./delete-comment";

/**
 * What a reader may do with one comment, and the boxes that doing it opens.
 * `children` is the comment's text, which the box for editing takes the place of.
 */
export function CommentActions({
  slug,
  commentId,
  commenterName,
  name,
  mine,
  source,
  canReply,
  canDelete,
  ban = null,
  children,
}: {
  slug: string;
  commentId: number;
  commenterName: string;
  name: string | null;
  mine: boolean;
  /** The Markdown as written, for the reader who may edit it; null for others. */
  source: string | null;
  canReply: boolean;
  canDelete: boolean;
  /** The commenter, for the admin who may ban them; null for others. */
  ban?: { userId: number; banned: boolean } | null;
  children: ReactNode;
}) {
  // A reply box is open as long as it has a draft, so an unsent one reappears.
  const [draft, setDraft] = useCommentDraft(slug, commentId);
  const replyRef = useRef<HTMLButtonElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const [edit, setEdit] = useCommentDraft(slug, `edit-${commentId}`);
  const editRef = useRef<HTMLButtonElement>(null);
  const editBoxRef = useRef<HTMLTextAreaElement>(null);
  const editRegionRef = useRef<HTMLDivElement>(null);
  const editing = source !== null && edit !== null;

  function closeEdit() {
    flushSync(() => setEdit(null));
    // The box goes away, and would take the focus along.
    editRef.current?.focus();
  }

  // Saving takes a while, in which the reader may have gone on to something else.
  function closeSavedEdit() {
    const focused = document.activeElement;
    if (focused === document.body || editRegionRef.current?.contains(focused)) {
      closeEdit();
    } else {
      setEdit(null);
    }
  }

  return (
    <>
      {editing ? (
        <div ref={editRegionRef} className="mt-2">
          <CommentComposer
            slug={slug}
            name={name}
            editing={{ commentId, source }}
            textRef={editBoxRef}
            onCancel={closeEdit}
            // Called from an effect, where React cannot flush; so just after it.
            onSaved={() => queueMicrotask(closeSavedEdit)}
          />
        </div>
      ) : (
        <>
          {children}
          <div className="mt-1 -ml-2 flex flex-wrap gap-1">
            {canReply ? (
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
            ) : null}
            {source !== null ? (
              <Button
                ref={editRef}
                variant="ghost"
                size="xs"
                className="text-muted-foreground"
                aria-label={`Edit comment by ${commenterName}`}
                onClick={() => {
                  flushSync(() => setEdit(source));
                  editBoxRef.current?.focus();
                }}
              >
                <Pencil aria-hidden="true" />
                Edit
              </Button>
            ) : null}
            {canDelete ? (
              <DeleteComment
                returnPath={`/posts/${slug}?through=${commentId}#comment-${commentId}`}
                commentId={commentId}
                commenterName={commenterName}
                mine={mine}
              />
            ) : null}
            {ban?.banned ? (
              <Badge variant="destructive" className="self-center">
                Banned
              </Badge>
            ) : ban ? (
              <BanDialog
                userId={ban.userId}
                name={commenterName}
                returnPath={`/posts/${slug}?through=${commentId}#comment-${commentId}`}
              />
            ) : null}
          </div>
        </>
      )}
      {canReply && draft !== null ? (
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
