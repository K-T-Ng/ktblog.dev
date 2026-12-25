"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { apiMutation } from "@/lib/api/mutation";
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
  const [failed, setFailed] = useState(false);

  function createDraft() {
    setFailed(false);
    startCreating(async () => {
      try {
        const response = await apiMutation(`/api/admin/${kind}s`, {
          method: "POST",
        });
        if (!response.ok) {
          throw new Error(
            `POST /api/admin/${kind}s answered ${response.status}`,
          );
        }
        const draft: Created = await response.json();
        router.push(`/admin/${kind}s/${draft.id}`);
      } catch {
        setFailed(true);
      }
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button disabled={creating} onClick={createDraft}>
        {creating ? "Creating…" : `New ${kind}`}
      </Button>
      {failed ? (
        <p role="alert" className="text-destructive text-sm">
          Could not create the {kind}. Please try again.
        </p>
      ) : null}
    </div>
  );
}
