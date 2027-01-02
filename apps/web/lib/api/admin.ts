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

export type AdminProjectSummary =
  components["schemas"]["AdminProjectSummaryResponse"];

// The largest page the API gives, so that moves rarely cross pages.
const PROJECT_PAGE_SIZE = 50;

export async function fetchAdminProjectPage(page: number) {
  const { data, response } = await createApiClient().GET(
    "/api/admin/projects",
    {
      params: { query: { page, size: PROJECT_PAGE_SIZE } },
      ...(await asSignedInUser()),
    },
  );
  if (!data) {
    throw new Error(`GET /api/admin/projects answered ${response.status}`);
  }
  return data;
}

export async function fetchAdminProject(id: number) {
  const { data, response } = await createApiClient().GET(
    "/api/admin/projects/{id}",
    { params: { path: { id } }, ...(await asSignedInUser()) },
  );
  if (response.status === 404) return null;
  if (!data) {
    throw new Error(
      `GET /api/admin/projects/${id} answered ${response.status}`,
    );
  }
  return data;
}

export async function fetchAdminAbout() {
  const { data, response } = await createApiClient().GET(
    "/api/admin/about",
    await asSignedInUser(),
  );
  if (!data) {
    throw new Error(`GET /api/admin/about answered ${response.status}`);
  }
  return data;
}

export type AdminComment = components["schemas"]["AdminCommentResponse"];

export async function fetchAdminCommentPage(page: number) {
  const { data, response } = await createApiClient().GET(
    "/api/admin/comments",
    { params: { query: { page } }, ...(await asSignedInUser()) },
  );
  if (!data) {
    throw new Error(`GET /api/admin/comments answered ${response.status}`);
  }
  return data;
}

export async function fetchCommentSettings() {
  const { data, response } = await createApiClient().GET(
    "/api/admin/comment-settings",
    await asSignedInUser(),
  );
  if (!data) {
    throw new Error(
      `GET /api/admin/comment-settings answered ${response.status}`,
    );
  }
  return data;
}

export type Ban = components["schemas"]["BanResponse"];

export async function fetchBanPage(page: number) {
  const { data, response } = await createApiClient().GET("/api/admin/bans", {
    params: { query: { page } },
    ...(await asSignedInUser()),
  });
  if (!data) {
    throw new Error(`GET /api/admin/bans answered ${response.status}`);
  }
  return data;
}
