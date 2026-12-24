import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const cacheTag = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag }));

import { fetchProjects } from "./projects";

const project = {
  name: "ktblog.dev",
  summary: "This site",
  description: "Personal blog",
  techTags: ["Kotlin"],
  links: ["https://github.com/K-T-Ng/ktblog.dev"],
};

describe("projects api", () => {
  beforeEach(() => {
    vi.stubEnv("API_INTERNAL_URL", "http://example.test:9000");
    vi.stubEnv("OTEL_EXPORTER_OTLP_ENDPOINT", "http://otel.test:4318");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("returns the items of the projects page", async () => {
    const page = {
      items: [project],
      page: 0,
      size: 50,
      totalItems: 1,
      totalPages: 1,
    };
    const fetchMock = vi.fn().mockResolvedValue(Response.json(page));
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchProjects()).resolves.toEqual([project]);
    const request: Request = fetchMock.mock.calls[0][0];
    expect(request.url).toBe("http://example.test:9000/api/projects?size=50");
  });

  it("throws when the request fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("boom", { status: 500 })),
    );

    await expect(fetchProjects()).rejects.toThrow("Failed to load projects");
  });

  // Set before the request, so that a cached "not found" carries it too.
  it("tags the projects", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response("{}", { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);
    cacheTag.mockClear();

    await expect(fetchProjects()).rejects.toThrow();

    expect(cacheTag).toHaveBeenCalledExactlyOnceWith("projects");
    expect(cacheTag).toHaveBeenCalledBefore(fetchMock);
  });
});
