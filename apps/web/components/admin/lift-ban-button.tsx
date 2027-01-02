"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { apiMutation } from "@/lib/api/mutation";
import { problemCode } from "@/lib/api/problem";

/** Lifts one ban, also one whose user is gone. */
export function LiftBanButton({
  banId,
  name,
  returnPath,
}: {
  banId: number;
  name: string;
  /** Where sign-in comes back to, should the session have ended. */
  returnPath: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  function lift() {
    setFailed(false);
    startTransition(async () => {
      try {
        const response = await apiMutation(`/api/admin/bans/${banId}`, {
          method: "DELETE",
        });
        if (response.status === 401) {
          router.push(`/login?next=${encodeURIComponent(returnPath)}`);
        } else if (
          response.ok ||
          (await problemCode(response)) === "ban_not_found"
        ) {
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
    <>
      <Button
        variant="outline"
        size="sm"
        aria-label={`Lift ban of ${name}`}
        disabled={pending}
        onClick={lift}
      >
        Lift ban
      </Button>
      {failed ? (
        <p role="alert" className="text-destructive mt-1 text-sm">
          Could not lift the ban. Please try again.
        </p>
      ) : null}
    </>
  );
}
