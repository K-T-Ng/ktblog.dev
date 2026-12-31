import { revalidateTag } from "next/cache";

import type { PublicContentKind } from "@/lib/admin/refresh-public-content";
import { lookUpCurrentUser } from "@/lib/auth/current-user";

const KINDS: readonly string[] = [
  "posts",
  "projects",
  "about",
] satisfies PublicContentKind[];
const isKind = (kind: unknown): kind is PublicContentKind =>
  typeof kind === "string" && KINDS.includes(kind);

/**
 * Whether a page of this host sent the request. Next.js checks this for server
 * actions, but not for route handlers. Caddy passes `Host` through unchanged.
 */
function isSameOrigin(request: Request): boolean {
  const origin = URL.parse(request.headers.get("origin") ?? "");
  return origin !== null && origin.host === request.headers.get("host");
}

async function kindOf(request: Request): Promise<PublicContentKind | null> {
  try {
    const { kind } = await request.json();
    return isKind(kind) ? kind : null;
  } catch {
    return null;
  }
}

/** Makes the next reader wait for fresh data of one kind of content (ADR 0009). */
export async function POST(request: Request): Promise<Response> {
  const user = await lookUpCurrentUser();
  if (user === "unavailable") return new Response(null, { status: 503 });
  if (!user) return new Response(null, { status: 401 });
  if (!user.admin || !isSameOrigin(request)) {
    return new Response(null, { status: 403 });
  }
  const kind = await kindOf(request);
  if (!kind) return new Response(null, { status: 400 });

  revalidateTag(kind, { expire: 0 });
  return new Response(null, { status: 204 });
}
