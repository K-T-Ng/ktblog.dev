import { cookies } from "next/headers";
import { createApiClient } from "./client";
import type { components } from "./schema";

export type AdminPostSummary =
  components["schemas"]["AdminPostSummaryResponse"];

// Admin reads act as the signed-in user and are never cached.
async function asSignedInUser() {
  return {
    headers: { cookie: (await cookies()).toString() },
    cache: "no-store" as const,
  };
}

export async function fetchAdminPostPage(page: number) {
  const { data, response } = await createApiClient().GET("/api/admin/posts", {
    params: { query: { page } },
    ...(await asSignedInUser()),
  });
  if (!data) {
    throw new Error(`GET /api/admin/posts answered ${response.status}`);
  }
  return data;
}

export async function fetchAdminPost(id: number) {
  const { data, response } = await createApiClient().GET(
    "/api/admin/posts/{id}",
    { params: { path: { id } }, ...(await asSignedInUser()) },
  );
  if (response.status === 404) return null;
  if (!data) {
    throw new Error(`GET /api/admin/posts/${id} answered ${response.status}`);
  }
  return data;
}
