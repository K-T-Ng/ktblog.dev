import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiMutation } from "./mutation";

const cookie = vi.hoisted(() => ({ value: "" }));

function csrfResponse(token: string) {
  return Response.json({ headerName: "X-XSRF-TOKEN", token });
}

function headerOf(call: unknown[], name: string) {
  return new Headers((call[1] as RequestInit).headers).get(name);
}

describe("apiMutation", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    cookie.value = "";
    vi.stubGlobal("document", {
      get cookie() {
        return cookie.value;
      },
      set cookie(value: string) {
        cookie.value = value;
      },
    });
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends the XSRF-TOKEN cookie as X-XSRF-TOKEN without fetching a token", async () => {
    cookie.value = "theme=dark; XSRF-TOKEN=abc%3D";
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));

    await apiMutation("/api/auth/logout", { method: "POST" });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/auth/logout");
    expect(headerOf(fetchMock.mock.calls[0], "X-XSRF-TOKEN")).toBe("abc=");
    expect((fetchMock.mock.calls[0][1] as RequestInit).method).toBe("POST");
  });

  it("fetches a token first when the cookie is missing", async () => {
    fetchMock
      .mockResolvedValueOnce(csrfResponse("fresh"))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    await apiMutation("/api/auth/logout", { method: "POST" });

    expect(fetchMock.mock.calls[0][0]).toBe("/api/auth/csrf");
    expect(headerOf(fetchMock.mock.calls[1], "X-XSRF-TOKEN")).toBe("fresh");
  });

  it("refreshes the token and retries once on a CSRF 403", async () => {
    cookie.value = "XSRF-TOKEN=stale";
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 403 }))
      .mockResolvedValueOnce(csrfResponse("renewed"))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    const response = await apiMutation("/api/auth/logout", { method: "POST" });

    expect(response.status).toBe(204);
    expect(fetchMock.mock.calls[1][0]).toBe("/api/auth/csrf");
    expect(headerOf(fetchMock.mock.calls[2], "X-XSRF-TOKEN")).toBe("renewed");
  });

  it("gives up after one retry and returns the second 403", async () => {
    cookie.value = "XSRF-TOKEN=stale";
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 403 }))
      .mockResolvedValueOnce(csrfResponse("renewed"))
      .mockResolvedValueOnce(new Response(null, { status: 403 }));

    const response = await apiMutation("/api/auth/logout", { method: "POST" });

    expect(response.status).toBe(403);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
