import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiMutation } from "./mutation";

const cookie = vi.hoisted(() => ({ value: "" }));

function csrfResponse(token: string) {
  return Response.json({ headerName: "X-XSRF-TOKEN", token });
}

function csrfForbidden() {
  return Response.json(
    { status: 403, detail: "Invalid CSRF token" },
    { status: 403, headers: { "Content-Type": "application/problem+json" } },
  );
}

function accessDenied() {
  return Response.json(
    { status: 403, detail: "Access denied" },
    { status: 403, headers: { "Content-Type": "application/problem+json" } },
  );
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
      .mockResolvedValueOnce(csrfForbidden())
      .mockResolvedValueOnce(csrfResponse("renewed"))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    const response = await apiMutation("/api/auth/logout", { method: "POST" });

    expect(response.status).toBe(204);
    expect(fetchMock.mock.calls[1][0]).toBe("/api/auth/csrf");
    expect(headerOf(fetchMock.mock.calls[2], "X-XSRF-TOKEN")).toBe("renewed");
  });

  it("returns a non-CSRF 403 without refreshing the token or retrying", async () => {
    cookie.value = "XSRF-TOKEN=ok";
    fetchMock.mockResolvedValueOnce(accessDenied());

    const response = await apiMutation("/api/posts", { method: "DELETE" });

    expect(response.status).toBe(403);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("sends a JSON body with a Content-Type header", async () => {
    cookie.value = "XSRF-TOKEN=ok";
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));

    await apiMutation("/api/posts", { method: "POST", body: { title: "Hi" } });

    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.body).toBe('{"title":"Hi"}');
    expect(headerOf(fetchMock.mock.calls[0], "Content-Type")).toBe(
      "application/json",
    );
  });

  it("gives up after one retry and returns the second 403", async () => {
    cookie.value = "XSRF-TOKEN=stale";
    fetchMock
      .mockResolvedValueOnce(csrfForbidden())
      .mockResolvedValueOnce(csrfResponse("renewed"))
      .mockResolvedValueOnce(csrfForbidden());

    const response = await apiMutation("/api/auth/logout", { method: "POST" });

    expect(response.status).toBe(403);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
