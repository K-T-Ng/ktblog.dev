"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { apiMutation } from "@/lib/api/mutation";
import type { components } from "@/lib/api/schema";

export function NewPostButton() {
  const router = useRouter();
  // A transition stays pending until the new page is shown, and does not stay
  // stuck when the reader comes back to this preserved page.
  const [creating, startCreating] = useTransition();
  const [failed, setFailed] = useState(false);

  function createPost() {
    setFailed(false);
    startCreating(async () => {
      try {
        const response = await apiMutation("/api/admin/posts", {
          method: "POST",
        });
        if (!response.ok) {
          throw new Error(`POST /api/admin/posts answered ${response.status}`);
        }
        const post: components["schemas"]["CreatedPostResponse"] =
          await response.json();
        router.push(`/admin/posts/${post.id}`);
      } catch {
        setFailed(true);
      }
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button disabled={creating} onClick={createPost}>
        {creating ? "Creating…" : "New post"}
      </Button>
      {failed ? (
        <p role="alert" className="text-destructive text-sm">
          Could not create the post. Please try again.
        </p>
      ) : null}
    </div>
  );
}
