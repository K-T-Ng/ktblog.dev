import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const io = vi.hoisted(() => vi.fn<() => Promise<void>>());
vi.mock("next/cache", () => ({ io }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ toString: () => "SESSION=abc" }),
}));

import { fetchCommentThreads } from "./comments";

const WINDOW = { threads: [], nextThrough: null };

describe("fetchCommentThreads", () => {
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

  it.each([
    [null, ""],
    [184, "?through=184"],
  ])(
    "reads as the reader, without caching and with a timeout (through %s)",
    async (through, query) => {
      const fetchMock = vi.fn().mockResolvedValue(Response.json(WINDOW));
      vi.stubGlobal("fetch", fetchMock);
      const timeout = vi.spyOn(AbortSignal, "timeout");

      await expect(fetchCommentThreads("outbox", through)).resolves.toEqual(
        WINDOW,
      );
      const [request] = fetchMock.mock.calls[0];
      expect(request.url).toBe(
        `http://api.test:8080/api/posts/outbox/comments${query}`,
      );
      expect(request.headers.get("cookie")).toBe("SESSION=abc");
      expect(request.cache).toBe("no-store");
      expect(timeout).toHaveBeenCalledWith(2000);
    },
  );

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

    await expect(fetchCommentThreads("outbox", null)).resolves.toBeNull();
    expect(console.error).toHaveBeenCalled();
  });
});
