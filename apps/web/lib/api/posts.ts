import { cacheLife, cacheTag } from "next/cache";
import { createApiClient } from "./client";
import type { components } from "./schema";

export type PostPage = components["schemas"]["PostPage"];
export type Post = components["schemas"]["PostResponse"];
export type PostSummary = components["schemas"]["PostSummaryResponse"];

export const POST_REVALIDATE_SECONDS = 300;

export async function fetchPostPage(
  page: number,
  size?: number,
): Promise<PostPage> {
  "use cache";
  cacheLife({ revalidate: POST_REVALIDATE_SECONDS });
  cacheTag("posts");

  const { data } = await createApiClient().GET("/api/posts", {
    params: { query: { page, size } },
  });
  if (!data) {
    throw new Error("Failed to load posts");
  }
  return data;
}

export async function fetchPost(slug: string): Promise<Post | null> {
  "use cache";
  cacheLife({ revalidate: POST_REVALIDATE_SECONDS });
  cacheTag("posts");

  const { data, response } = await createApiClient().GET("/api/posts/{slug}", {
    params: { path: { slug } },
  });
  if (response.status === 404) {
    return null;
  }
  if (!data) {
    throw new Error(`Failed to load post ${slug}`);
  }
  return data;
}
