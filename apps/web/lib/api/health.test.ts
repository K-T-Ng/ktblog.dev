import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchHealth } from "./health";

describe("fetchHealth", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("returns the parsed body from the configured internal URL", async () => {
    vi.stubEnv("API_INTERNAL_URL", "http://example.test:9000");
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        Response.json({ status: "UP", databaseReachable: true }),
      );
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchHealth()).resolves.toEqual({
      status: "UP",
      databaseReachable: true,
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "http://example.test:9000/api/health",
      expect.anything(),
    );
  });

  it("returns null when the API is unreachable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("down")));

    await expect(fetchHealth()).resolves.toBeNull();
  });

  it("returns null on a non-OK response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("boom", { status: 502 })),
    );

    await expect(fetchHealth()).resolves.toBeNull();
  });
});
