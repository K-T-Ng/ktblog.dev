import { redirect } from "next/navigation";
import { lookUpCurrentUser, type CurrentUser } from "./current-user";

/**
 * Gate of every page for signed-in users; returns the one who passed it. A
 * visitor who is signed out goes to sign-in and comes back to `path`.
 * Throws when the API cannot say who the visitor is.
 */
export async function requireUser(path: string): Promise<CurrentUser> {
  const user = await lookUpCurrentUser();
  // The route's error page offers another try.
  if (user === "unavailable") {
    throw new Error("Could not check who is signed in");
  }
  if (!user) redirect(`/login?next=${encodeURIComponent(path)}`);
  return user;
}
