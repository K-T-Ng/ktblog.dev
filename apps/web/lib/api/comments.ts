import { trace } from "@opentelemetry/api";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { createApiClient } from "./client";
import type { components } from "./schema";

export type PostComment = components["schemas"]["CommentResponse"];
export type CommentThreadWindow = components["schemas"]["CommentThreadWindow"];

const TIMEOUT_MS = 2000;

function reportFailure(error: unknown): null {
  console.error("Could not load the comments of a post", error);
  trace.getActiveSpan()?.recordException(error as Error);
  return null;
}

/**
 * The comment threads of a post from the oldest on, at least as far as the
 * comment `through`, as this reader sees them; null when the API cannot say.
 */
export async function fetchCommentThreads(
  slug: string,
  through: number | null,
): Promise<CommentThreadWindow | null> {
  const cookieStore = await cookies();
  // As in `lookUpCurrentUser`: a runtime prefetch must stop before `fetch`.
  await io();

  try {
    const { data, response } = await createApiClient().GET(
      "/api/posts/{slug}/comments",
      {
        params: {
          path: { slug },
          query: { through: through ?? undefined },
        },
        headers: { cookie: cookieStore.toString() },
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );
    return (
      data ??
      reportFailure(
        new Error(`GET comments of ${slug} answered ${response.status}`),
      )
    );
  } catch (error) {
    return reportFailure(error);
  }
}
