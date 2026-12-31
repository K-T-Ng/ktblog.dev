"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { apiMutation } from "@/lib/api/mutation";
import { isProblem } from "@/lib/api/problem";
import type { components } from "@/lib/api/schema";

type Created =
  | components["schemas"]["CreatedPostResponse"]
  | components["schemas"]["CreatedProjectResponse"];

/** Creates an empty draft and opens its editor. */
export function NewDraftButton({ kind }: { kind: "post" | "project" }) {
  const router = useRouter();
  // A transition stays pending until the new page is shown, and does not stay
  // stuck when the reader comes back to this preserved page.
  const [creating, startCreating] = useTransition();
  // "unknown": no usable answer, so the draft may exist.
  const [failure, setFailure] = useState<"refused" | "unknown" | null>(null);

  function createDraft() {
    setFailure(null);
    startCreating(async () => {
      try {
        const response = await apiMutation(`/api/admin/${kind}s`, {
          method: "POST",
        });
        if (isProblem(response)) {
          setFailure("refused");
          return;
        }
        if (response.ok) {
          const draft: Created = await response.json();
          router.push(`/admin/${kind}s/${draft.id}`);
          return;
        }
      } catch {
        // A timeout, a network error or an unreadable body.
      }
      setFailure("unknown");
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button disabled={creating} onClick={createDraft}>
        {creating ? "Creating…" : `New ${kind}`}
      </Button>
      {failure ? (
        <p role="alert" className="text-destructive text-sm">
          {failure === "refused"
            ? `Could not create the ${kind}. Please try again.`
            : `The ${kind} may have been created. Check the list before you try again.`}
        </p>
      ) : null}
    </div>
  );
}
