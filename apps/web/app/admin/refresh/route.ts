import { revalidateTag } from "next/cache";

import {
  PUBLIC_CONTENT_KINDS,
  type PublicContentKind,
} from "@/lib/admin/refresh-public-content";
import { refuseNonAdmin } from "@/lib/auth/refuse-non-admin";

const isKind = (kind: unknown): kind is PublicContentKind =>
  (PUBLIC_CONTENT_KINDS as readonly unknown[]).includes(kind);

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
  const refusal = await refuseNonAdmin();
  if (refusal) return refusal;
  if (!isSameOrigin(request)) return new Response(null, { status: 403 });
  const kind = await kindOf(request);
  if (!kind) return new Response(null, { status: 400 });

  revalidateTag(kind, { expire: 0 });
  return new Response(null, { status: 204 });
}
