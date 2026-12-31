import { lookUpCurrentUser } from "./current-user";

/**
 * Gate of every admin route handler: the answer that refuses this request, or
 * null for the admin. Admin pages use `requireAdmin` instead.
 */
export async function refuseNonAdmin(): Promise<Response | null> {
  const user = await lookUpCurrentUser();
  if (user === "unavailable") return new Response(null, { status: 503 });
  if (!user) return new Response(null, { status: 401 });
  if (!user.admin) return new Response(null, { status: 403 });
  return null;
}
