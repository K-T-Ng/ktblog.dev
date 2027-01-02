import { notFound } from "next/navigation";
import type { CurrentUser } from "./current-user";
import { requireUser } from "./require-user";

/**
 * Gate of every admin page; returns the admin who passed it. Like
 * `requireUser`, but a signed-in reader gets the 404 page. The API enforces
 * the same rule on its own.
 */
export async function requireAdmin(path: string): Promise<CurrentUser> {
  const user = await requireUser(path);
  if (!user.admin) notFound();
  return user;
}
