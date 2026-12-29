import { trace } from "@opentelemetry/api";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { createApiClient } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";

export type CurrentUser = components["schemas"]["CurrentUserResponse"];

const SESSION_COOKIE = "SESSION";
const TIMEOUT_MS = 2000;

function reportFailure(error: Error): "unavailable" {
  console.error("Could not load the current user", error);
  trace.getActiveSpan()?.recordException(error);
  return "unavailable";
}

/**
 * Who makes this request: the signed-in user, null when signed out, or
 * "unavailable" when the API could not say. Never throws for an API failure.
 */
export async function lookUpCurrentUser(): Promise<
  CurrentUser | null | "unavailable"
> {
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

/** The signed-in user, or null also when that cannot be told: for what must not break. */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const user = await lookUpCurrentUser();
  return user === "unavailable" ? null : user;
}
