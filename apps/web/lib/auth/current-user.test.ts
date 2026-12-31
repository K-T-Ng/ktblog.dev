import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const cookieStore = vi.hoisted(() => ({ value: "" }));
const io = vi.hoisted(() => vi.fn<() => Promise<void>>());
vi.mock("next/cache", () => ({ io }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    has: (name: string) => cookieStore.value.includes(`${name}=`),
    toString: () => cookieStore.value,
  }),
}));

import { getCurrentUser, lookUpCurrentUser } from "./current-user";

const USER = {
  id: 42,
  displayName: "K-T-Ng",
  avatarUrl: null,
  provider: "github",
  admin: true,
};

describe("getCurrentUser", () => {
  beforeEach(() => {
    vi.stubEnv("API_INTERNAL_URL", "http://api.test:8080");
    vi.stubEnv("OTEL_EXPORTER_OTLP_ENDPOINT", "http://otel.test:4318");
    cookieStore.value = "SESSION=abc; theme=dark";
    io.mockReset().mockResolvedValue(undefined);
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("returns null without calling the API when there is no SESSION cookie", async () => {
    cookieStore.value = "theme=dark";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(getCurrentUser()).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns the user on 200 and forwards the cookie without caching", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json(USER));
    vi.stubGlobal("fetch", fetchMock);

    await expect(getCurrentUser()).resolves.toEqual(USER);
    const [request] = fetchMock.mock.calls[0];
    expect(request.url).toBe("http://api.test:8080/api/auth/me");
    expect(request.headers.get("cookie")).toBe("SESSION=abc; theme=dark");
    expect(request.cache).toBe("no-store");
  });

  it("returns null on 401 without logging an error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(null, { status: 401 })),
    );

    await expect(getCurrentUser()).resolves.toBeNull();
    expect(console.error).not.toHaveBeenCalled();
  });

  it("returns null and logs an error on 500", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(null, { status: 500 })),
    );

    await expect(getCurrentUser()).resolves.toBeNull();
    expect(console.error).toHaveBeenCalled();
  });

  it("returns null and logs an error on a network error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("down")));

    await expect(getCurrentUser()).resolves.toBeNull();
    expect(console.error).toHaveBeenCalled();
  });

  it("gives the request a 2 second timeout", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json(USER));
    vi.stubGlobal("fetch", fetchMock);
    const timeout = vi.spyOn(AbortSignal, "timeout");

    await getCurrentUser();
    expect(timeout).toHaveBeenCalledWith(2000);
  });

  // The fetch reads the clock, which Next rejects during a prerender. `io()`
  // never resolves there, so nothing after it may run before it does.
  it("does not call the API until io() resolves", async () => {
    const gate = Promise.withResolvers<void>();
    io.mockReturnValue(gate.promise);
    const fetchMock = vi.fn().mockResolvedValue(Response.json(USER));
    vi.stubGlobal("fetch", fetchMock);

    const user = getCurrentUser();
    await new Promise((resolve) => setTimeout(resolve));
    expect(fetchMock).not.toHaveBeenCalled();

    gate.resolve();
    await expect(user).resolves.toEqual(USER);
  });
});

describe("lookUpCurrentUser", () => {
  beforeEach(() => {
    vi.stubEnv("API_INTERNAL_URL", "http://api.test:8080");
    vi.stubEnv("OTEL_EXPORTER_OTLP_ENDPOINT", "http://otel.test:4318");
    cookieStore.value = "SESSION=abc";
    io.mockReset().mockResolvedValue(undefined);
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("is null when the API says the visitor is signed out", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(null, { status: 401 })),
    );

    await expect(lookUpCurrentUser()).resolves.toBeNull();
  });

  it.each([
    ["fails", async () => new Response(null, { status: 503 })],
    [
      "times out",
      async () => {
        throw new DOMException("Timed out", "TimeoutError");
      },
    ],
  ])("is unavailable when the API %s", async (_, answer) => {
    vi.stubGlobal("fetch", vi.fn(answer));

    await expect(lookUpCurrentUser()).resolves.toBe("unavailable");
  });
});
