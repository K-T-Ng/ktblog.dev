import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const cacheTag = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag }));

import { fetchPost, fetchPostPage } from "./posts";

const post = {
  slug: "hello",
  title: "Hello",
  summary: "Hi",
  body: "# Hello",
  publishedAt: "2026-01-01T00:00:00Z",
};

describe("posts api", () => {
  beforeEach(() => {
    vi.stubEnv("API_INTERNAL_URL", "http://example.test:9000");
    vi.stubEnv("OTEL_EXPORTER_OTLP_ENDPOINT", "http://otel.test:4318");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("requests the given page of posts", async () => {
    const page = { items: [], page: 2, size: 10, totalItems: 0, totalPages: 0 };
    const fetchMock = vi.fn().mockResolvedValue(Response.json(page));
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchPostPage(2)).resolves.toEqual(page);
    const request: Request = fetchMock.mock.calls[0][0];
    expect(request.url).toBe("http://example.test:9000/api/posts?page=2");
  });

  it("requests a custom page size when given", async () => {
    const page = { items: [], page: 0, size: 5, totalItems: 0, totalPages: 0 };
    const fetchMock = vi.fn().mockResolvedValue(Response.json(page));
    vi.stubGlobal("fetch", fetchMock);

    await fetchPostPage(0, 5);
    const request: Request = fetchMock.mock.calls[0][0];
    expect(request.url).toBe(
      "http://example.test:9000/api/posts?page=0&size=5",
    );
  });

  it("throws when the list request fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("boom", { status: 500 })),
    );

    await expect(fetchPostPage(0)).rejects.toThrow("Failed to load posts");
  });

  it("returns the post for a known slug", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(post)));

    await expect(fetchPost("hello")).resolves.toEqual(post);
  });

  it("returns null for an unknown slug", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("{}", { status: 404 })),
    );

    await expect(fetchPost("missing")).resolves.toBeNull();
  });

  it("throws on other failures", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("boom", { status: 500 })),
    );

    await expect(fetchPost("hello")).rejects.toThrow("Failed to load post");
  });

  // Set before the request, so that a cached "not found" carries it too.
  it("tags the post list", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response("{}", { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);
    cacheTag.mockClear();

    await expect(fetchPostPage(0)).rejects.toThrow();

    expect(cacheTag).toHaveBeenCalledExactlyOnceWith("posts");
    expect(cacheTag).toHaveBeenCalledBefore(fetchMock);
  });

  // Set before the request, so that a cached "not found" carries it too.
  it("tags a single post", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response("{}", { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);
    cacheTag.mockClear();

    await expect(fetchPost("hello")).rejects.toThrow();

    expect(cacheTag).toHaveBeenCalledExactlyOnceWith("posts");
    expect(cacheTag).toHaveBeenCalledBefore(fetchMock);
  });
});
