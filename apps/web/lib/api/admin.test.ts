import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({
  cookies: async () => ({ toString: () => "SESSION=abc" }),
}));

import {
  fetchAdminCommentPage,
  fetchAdminPost,
  fetchAdminPostPage,
  fetchAdminProject,
  fetchAdminProjectPage,
  fetchBanPage,
  fetchCommentSettings,
} from "./admin";

describe("admin api", () => {
  beforeEach(() => {
    vi.stubEnv("API_INTERNAL_URL", "http://api.test:8080");
    vi.stubEnv("OTEL_EXPORTER_OTLP_ENDPOINT", "http://otel.test:4318");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("reads a page of posts as the signed-in user, never cached", async () => {
    const page = { items: [], page: 1, size: 10, totalItems: 0, totalPages: 0 };
    const fetchMock = vi.fn().mockResolvedValue(Response.json(page));
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchAdminPostPage(1)).resolves.toEqual(page);
    const request: Request = fetchMock.mock.calls[0][0];
    expect(request.url).toBe("http://api.test:8080/api/admin/posts?page=1");
    expect(request.headers.get("cookie")).toBe("SESSION=abc");
    expect(request.cache).toBe("no-store");
  });

  it("throws when the list request fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("boom", { status: 500 })),
    );

    await expect(fetchAdminPostPage(0)).rejects.toThrow("answered 500");
  });

  it("reads a page of the largest size of projects, never cached", async () => {
    const page = { items: [], page: 1, size: 50, totalItems: 0, totalPages: 0 };
    const fetchMock = vi.fn().mockResolvedValue(Response.json(page));
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchAdminProjectPage(1)).resolves.toEqual(page);
    const request: Request = fetchMock.mock.calls[0][0];
    expect(request.url).toBe(
      "http://api.test:8080/api/admin/projects?page=1&size=50",
    );
    expect(request.headers.get("cookie")).toBe("SESSION=abc");
    expect(request.cache).toBe("no-store");
  });

  it("throws when the project list request fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("boom", { status: 500 })),
    );

    await expect(fetchAdminProjectPage(0)).rejects.toThrow("answered 500");
  });

  it("reads one working copy", async () => {
    const post = { id: 7, title: "", status: "draft" };
    const fetchMock = vi.fn().mockResolvedValue(Response.json(post));
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchAdminPost(7)).resolves.toEqual(post);
    const request: Request = fetchMock.mock.calls[0][0];
    expect(request.url).toBe("http://api.test:8080/api/admin/posts/7");
    expect(request.headers.get("cookie")).toBe("SESSION=abc");
    expect(request.cache).toBe("no-store");
  });

  it("reads one project's working copy, or null when there is none", async () => {
    const project = { id: 8, name: "", status: "draft" };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json(project))
      .mockResolvedValueOnce(new Response("{}", { status: 404 }))
      .mockResolvedValueOnce(new Response("boom", { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchAdminProject(8)).resolves.toEqual(project);
    const request: Request = fetchMock.mock.calls[0][0];
    expect(request.url).toBe("http://api.test:8080/api/admin/projects/8");
    expect(request.headers.get("cookie")).toBe("SESSION=abc");
    expect(request.cache).toBe("no-store");
    await expect(fetchAdminProject(8)).resolves.toBeNull();
    await expect(fetchAdminProject(8)).rejects.toThrow("answered 500");
  });

  it("returns null for an unknown post and throws on other failures", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(new Response("{}", { status: 404 }))
        .mockResolvedValueOnce(new Response("boom", { status: 500 })),
    );

    await expect(fetchAdminPost(7)).resolves.toBeNull();
    await expect(fetchAdminPost(7)).rejects.toThrow("answered 500");
  });

  it.each([
    [
      "a page of comments",
      () => fetchAdminCommentPage(1),
      "/api/admin/comments?page=1",
      { items: [], page: 1, size: 10, totalItems: 0, totalPages: 0 },
    ],
    [
      "the comment settings",
      () => fetchCommentSettings(),
      "/api/admin/comment-settings",
      { paused: true },
    ],
    [
      "a page of bans",
      () => fetchBanPage(1),
      "/api/admin/bans?page=1",
      { items: [], page: 1, size: 10, totalItems: 0, totalPages: 0 },
    ],
  ])(
    "reads %s as the signed-in user, never cached",
    async (_, read, path, body) => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(Response.json(body))
        .mockResolvedValueOnce(new Response("boom", { status: 500 }));
      vi.stubGlobal("fetch", fetchMock);

      await expect(read()).resolves.toEqual(body);
      const request: Request = fetchMock.mock.calls[0][0];
      expect(request.url).toBe(`http://api.test:8080${path}`);
      expect(request.headers.get("cookie")).toBe("SESSION=abc");
      expect(request.cache).toBe("no-store");
      await expect(read()).rejects.toThrow("answered 500");
    },
  );
});
