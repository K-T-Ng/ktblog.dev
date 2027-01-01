import { trace } from "@opentelemetry/api";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { cache } from "react";
import { createApiClient } from "./client";
import type { components } from "./schema";

export type Engagement = components["schemas"]["PostEngagementResponse"];

const TIMEOUT_MS = 2000;

function reportFailure(error: unknown): null {
  console.error("Could not load the engagement of a post", error);
  trace.getActiveSpan()?.recordException(error as Error);
  return null;
}

/**
 * Likes and comments of a post as this reader sees them, or null when the API
 * cannot say. Read once per request, however many components ask.
 */
export const fetchEngagement = cache(
  async (slug: string): Promise<Engagement | null> => {
    const cookieStore = await cookies();
    // As in `lookUpCurrentUser`: a runtime prefetch must stop before `fetch`.
    await io();

    try {
      const { data, response } = await createApiClient().GET(
        "/api/posts/{slug}/engagement",
        {
          params: { path: { slug } },
          headers: { cookie: cookieStore.toString() },
          cache: "no-store",
          signal: AbortSignal.timeout(TIMEOUT_MS),
        },
      );
      return (
        data ??
        reportFailure(
          new Error(`GET engagement of ${slug} answered ${response.status}`),
        )
      );
    } catch (error) {
      return reportFailure(error);
    }
  },
);
