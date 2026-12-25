import { trace } from "@opentelemetry/api";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { createApiClient } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";

export type CurrentUser = components["schemas"]["CurrentUserResponse"];

const SESSION_COOKIE = "SESSION";
const TIMEOUT_MS = 2000;

function reportFailure(error: Error): null {
  console.error("Could not load the current user", error);
  trace.getActiveSpan()?.recordException(error);
  return null;
}

/** The signed-in user of this request, or null. Never throws: reading must not break on auth failures. */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const cookieStore = await cookies();
  if (!cookieStore.has(SESSION_COOKIE)) return null;

  // A runtime prefetch prerender resolves cookies(), and fetch reads the clock,
  // which Next rejects there. Outside the `try`: this is not an API failure.
  await io();

  try {
    const { data, response } = await createApiClient().GET("/api/auth/me", {
      headers: { cookie: cookieStore.toString() },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status === 401) return null;
    if (data === undefined) {
      return reportFailure(
        new Error(`GET /api/auth/me answered ${response.status}`),
      );
    }
    return data;
  } catch (error) {
    return reportFailure(
      error instanceof Error ? error : new Error(String(error)),
    );
  }
}
