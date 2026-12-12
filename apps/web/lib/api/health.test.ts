import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchHealth } from "./health";

describe("fetchHealth", () => {
  beforeEach(() => {
    vi.stubEnv("API_INTERNAL_URL", "http://example.test:9000");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("returns the parsed body from the configured internal URL", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        Response.json({ status: "UP", databaseReachable: true }),
      );
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchHealth()).resolves.toEqual({
      kind: "ok",
      health: { status: "UP", databaseReachable: true },
    });
    const request: Request = fetchMock.mock.calls[0][0];
    expect(request.url).toBe("http://example.test:9000/api/health");
  });

  it("reports unreachable when the request fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("down")));

    await expect(fetchHealth()).resolves.toEqual({ kind: "unreachable" });
  });

  it("reports unreachable on a non-OK response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("boom", { status: 502 })),
    );

    await expect(fetchHealth()).resolves.toEqual({ kind: "unreachable" });
  });

  it("fails fast when API_INTERNAL_URL is not set", async () => {
    vi.stubEnv("API_INTERNAL_URL", "");

    await expect(fetchHealth()).rejects.toThrow("API_INTERNAL_URL");
  });
});
