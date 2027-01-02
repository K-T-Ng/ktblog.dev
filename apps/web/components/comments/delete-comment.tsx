"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { apiMutation } from "@/lib/api/mutation";
import { problemCode } from "@/lib/api/problem";

/** The Delete action of one comment, which asks before it acts. */
export function DeleteComment({
  slug,
  commentId,
  commenterName,
  mine,
}: {
  slug: string;
  commentId: number;
  commenterName: string;
  mine: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  function remove() {
    setFailed(false);
    startTransition(async () => {
      try {
        const response = await apiMutation(`/api/comments/${commentId}`, {
          method: "DELETE",
        });
        if (response.status === 401) {
          const returnPath = `/posts/${slug}?through=${commentId}#comment-${commentId}`;
          router.push(`/login?next=${encodeURIComponent(returnPath)}`);
        } else if (
          response.ok ||
          // Gone already, which is what the reader asked for.
          (await problemCode(response)) === "comment_not_found"
        ) {
          // Together, so that the dialog stays until the comment is gone.
          startTransition(() => {
            setOpen(false);
            router.refresh();
          });
        } else {
          setFailed(true);
        }
      } catch {
        setFailed(true);
      }
    });
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        setFailed(false);
        setOpen(next);
      }}
    >
      <AlertDialogTrigger
        render={
          <Button
            variant="ghost"
            size="xs"
            className="text-muted-foreground"
            aria-label={`Delete comment by ${commenterName}`}
          />
        }
      >
        <Trash2 aria-hidden="true" />
        Delete
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this comment?</AlertDialogTitle>
          <AlertDialogDescription>
            {mine
              ? "The text is removed for good."
              : `The comment by ${commenterName} is removed for good.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {failed ? (
          <p role="alert" className="text-destructive text-sm">
            Could not delete the comment. Please try again.
          </p>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <Button variant="destructive" disabled={pending} onClick={remove}>
            {pending ? "Deleting…" : "Delete"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
