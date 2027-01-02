"use client";

import { Ban } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";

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
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { apiMutation } from "@/lib/api/mutation";
import { problemCode } from "@/lib/api/problem";

/** The Ban action against one commenter, which asks before it acts. */
export function BanDialog({
  userId,
  name,
  returnPath,
}: {
  userId: number;
  name: string;
  /** Where sign-in comes back to, should the session have ended. */
  returnPath: string;
}) {
  const router = useRouter();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [deleteContent, setDeleteContent] = useState(false);
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  function ban() {
    setFailed(false);
    startTransition(async () => {
      try {
        const response = await apiMutation("/api/admin/bans", {
          method: "POST",
          body: { userId, deleteContent },
        });
        if (response.status === 401) {
          router.push(`/login?next=${encodeURIComponent(returnPath)}`);
        } else if (
          response.ok ||
          // The account was deleted, and the new page shows what is left.
          (await problemCode(response)) === "ban_target_not_found"
        ) {
          // Together, so that the dialog stays until the new page is there.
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
        setDeleteContent(false);
        setOpen(next);
      }}
    >
      <AlertDialogTrigger
        render={
          <Button
            variant="ghost"
            size="xs"
            className="text-destructive hover:text-destructive"
            aria-label={`Ban ${name}`}
          />
        }
      >
        <Ban aria-hidden="true" />
        Ban
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Ban {name}?</AlertDialogTitle>
          <AlertDialogDescription>
            They can still read and sign in, but no longer like, comment or
            edit. You can lift the ban later.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <Label htmlFor={id} className="items-start">
          <Checkbox
            id={id}
            checked={deleteContent}
            onCheckedChange={setDeleteContent}
            disabled={pending}
          />
          <span>
            Also delete all comments and likes
            <span className="text-muted-foreground mt-1 block text-xs font-normal">
              Cannot be undone, not even by lifting the ban.
            </span>
          </span>
        </Label>
        {failed ? (
          <p role="alert" className="text-destructive text-sm">
            Could not ban the user. Please try again.
          </p>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <Button variant="destructive" disabled={pending} onClick={ban}>
            {pending ? "Banning…" : "Ban"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
