"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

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

/** The Delete account button, which asks before it acts. */
export function DeleteAccount({ providerName }: { providerName: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function deleteAccount() {
    setPending(true);
    setFailed(false);
    try {
      const response = await apiMutation("/api/auth/me", { method: "DELETE" });
      if (response.ok) {
        // A full load, so that nothing rendered for the deleted user stays in
        // the router's cache. Still pending until it has replaced this page.
        window.location.replace("/");
        return;
      }
      if (response.status === 401) {
        router.push(`/login?next=${encodeURIComponent("/account")}`);
      } else {
        setFailed(true);
      }
    } catch {
      setFailed(true);
    }
    setPending(false);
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
      <AlertDialogTrigger render={<Button variant="destructive" />}>
        Delete account
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete your account?</AlertDialogTitle>
          <AlertDialogDescription>
            Your likes and the text of all your comments are removed, and you
            are signed out everywhere. This cannot be undone. If you were
            banned, your {providerName} user id stays on the ban list.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {failed ? (
          <p role="alert" className="text-destructive text-sm">
            Could not delete your account. Please try again.
          </p>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={pending}
            onClick={deleteAccount}
          >
            {pending ? "Deleting…" : "Delete account"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
