import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "./current-user";

/**
 * Gate of every admin page. A visitor who is signed out goes to sign-in and
 * comes back to `path`; a signed-in reader gets the 404 page. The API enforces
 * the same rule on its own.
 */
export async function requireAdmin(path: string): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(path)}`);
  if (!user.admin) notFound();
}
