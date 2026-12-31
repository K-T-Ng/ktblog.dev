import { requestTimeout } from "@/lib/api/request-timeout";

export type PublicContentKind = "posts" | "projects" | "about";

/**
 * Browser call that makes the next reader wait for fresh data (ADR 0009). It is
 * given up after the request timeout, and any failure is thrown, so that the
 * editor can offer another try.
 */
export async function refreshPublicContent(
  kind: PublicContentKind,
): Promise<void> {
  const response = await fetch("/admin/refresh", {
    method: "POST",
    body: JSON.stringify({ kind }),
    signal: requestTimeout(),
  });
  if (!response.ok) {
    throw new Error(`POST /admin/refresh answered ${response.status}`);
  }
}
