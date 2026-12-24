"use server";

import { updateTag } from "next/cache";

import { getCurrentUser } from "@/lib/auth/current-user";

/**
 * Makes the next reader wait for fresh data of one kind of content (ADR 0009).
 * A failure is thrown, so that the editor can offer another try.
 */
export async function refreshPublicContent(
  kind: "posts" | "projects" | "about",
): Promise<void> {
  const user = await getCurrentUser();
  if (!user?.admin) throw new Error("Only the admin can refresh public pages");
  updateTag(kind);
}
