"use client";

import { useRouter } from "next/navigation";
import { useId, useOptimistic, useState, useTransition } from "react";

import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { apiMutation } from "@/lib/api/mutation";

/** Pauses commenting for the whole site, or lifts the pause. */
export function PauseSwitch({
  paused,
  returnPath,
}: {
  paused: boolean;
  /** Where sign-in comes back to, should the session have ended. */
  returnPath: string;
}) {
  const router = useRouter();
  const id = useId();
  // Falls back to `paused` when the change is over, which is the new page's
  // value after a success and the old one after a failure.
  const [shown, setShown] = useOptimistic(paused);
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  function change(next: boolean) {
    if (pending) return;
    setFailed(false);
    startTransition(async () => {
      setShown(next);
      try {
        const response = await apiMutation("/api/admin/comment-settings", {
          method: "PUT",
          body: { paused: next },
        });
        if (response.status === 401) {
          router.push(`/login?next=${encodeURIComponent(returnPath)}`);
        } else if (response.ok) {
          startTransition(() => router.refresh());
        } else {
          setFailed(true);
        }
      } catch {
        setFailed(true);
      }
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {failed ? (
        <p role="alert" className="text-destructive text-sm">
          Could not change the pause. Please try again.
        </p>
      ) : null}
      <Switch id={id} checked={shown} onCheckedChange={change} />
      <Label htmlFor={id}>Pause comments</Label>
    </div>
  );
}
