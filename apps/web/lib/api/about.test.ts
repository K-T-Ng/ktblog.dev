import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const cacheTag = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag }));

import { fetchAbout } from "./about";

const about = {
  introduction: "Hi.",
  stack: [{ name: "ops", items: ["Docker"] }],
};

describe("about api", () => {
  beforeEach(() => {
    vi.stubEnv("API_INTERNAL_URL", "http://example.test:9000");
    vi.stubEnv("OTEL_EXPORTER_OTLP_ENDPOINT", "http://otel.test:4318");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("returns the published About page", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json(about));
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchAbout()).resolves.toEqual(about);
    const request: Request = fetchMock.mock.calls[0][0];
    expect(request.url).toBe("http://example.test:9000/api/about");
  });

  // The tag is what a publish expires; it is set before the request.
  it("tags the page and throws when the request fails", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response("{}", { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchAbout()).rejects.toThrow("Failed to load the About page");

    expect(cacheTag).toHaveBeenLastCalledWith("about");
    expect(cacheTag).toHaveBeenCalledBefore(fetchMock);
  });
});
