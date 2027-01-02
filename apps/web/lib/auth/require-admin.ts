import { notFound, redirect } from "next/navigation";
import { lookUpCurrentUser, type CurrentUser } from "./current-user";

/**
 * Gate of every admin page; returns the admin who passed it. A visitor who is signed out goes to sign-in and
 * comes back to `path`; a signed-in reader gets the 404 page. The API enforces
 * the same rule on its own.
 * Throws when the API cannot say who the visitor is.
 */
export async function requireAdmin(path: string): Promise<CurrentUser> {
  const user = await lookUpCurrentUser();
  // The route's error page offers another try.
  if (user === "unavailable") {
    throw new Error("Could not check who is signed in");
  }
  if (!user) redirect(`/login?next=${encodeURIComponent(path)}`);
  if (!user.admin) notFound();
  return user;
}
