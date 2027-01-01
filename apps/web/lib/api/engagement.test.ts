import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const io = vi.hoisted(() => vi.fn<() => Promise<void>>());
vi.mock("next/cache", () => ({ io }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ toString: () => "SESSION=abc" }),
}));

import { fetchEngagement } from "./engagement";

const ENGAGEMENT = {
  likeCount: 12,
  commentCount: 3,
  liked: true,
  commenting: "allowed",
};

describe("fetchEngagement", () => {
  beforeEach(() => {
    vi.stubEnv("API_INTERNAL_URL", "http://api.test:8080");
    vi.stubEnv("OTEL_EXPORTER_OTLP_ENDPOINT", "http://otel.test:4318");
    io.mockReset().mockResolvedValue(undefined);
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("reads as the reader, without caching and with a timeout", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json(ENGAGEMENT));
    vi.stubGlobal("fetch", fetchMock);
    const timeout = vi.spyOn(AbortSignal, "timeout");

    await expect(fetchEngagement("outbox")).resolves.toEqual(ENGAGEMENT);
    const [request] = fetchMock.mock.calls[0];
    expect(request.url).toBe(
      "http://api.test:8080/api/posts/outbox/engagement",
    );
    expect(request.headers.get("cookie")).toBe("SESSION=abc");
    expect(request.cache).toBe("no-store");
    expect(timeout).toHaveBeenCalledWith(2000);
  });

  it.each([
    ["answers an error", async () => new Response(null, { status: 500 })],
    [
      "cannot be reached",
      async () => {
        throw new TypeError("down");
      },
    ],
  ])("is null and logs when the API %s", async (_, answer) => {
    vi.stubGlobal("fetch", vi.fn(answer));

    await expect(fetchEngagement("outbox")).resolves.toBeNull();
    expect(console.error).toHaveBeenCalled();
  });

  it("does not call the API until io() resolves", async () => {
    const gate = Promise.withResolvers<void>();
    io.mockReturnValue(gate.promise);
    const fetchMock = vi.fn().mockResolvedValue(Response.json(ENGAGEMENT));
    vi.stubGlobal("fetch", fetchMock);

    const engagement = fetchEngagement("outbox");
    await new Promise((resolve) => setTimeout(resolve));
    expect(fetchMock).not.toHaveBeenCalled();

    gate.resolve();
    await expect(engagement).resolves.toEqual(ENGAGEMENT);
  });
});
