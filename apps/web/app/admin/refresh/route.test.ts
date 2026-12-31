import { beforeEach, describe, expect, it, vi } from "vitest";

const { revalidateTag, lookUpCurrentUser } = vi.hoisted(() => ({
  revalidateTag: vi.fn(),
  lookUpCurrentUser: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidateTag }));
vi.mock("@/lib/auth/current-user", () => ({ lookUpCurrentUser }));

import { POST } from "./route";

// Behind the proxy, the server's own URL is not the one the browser used.
const refresh = (
  body: string,
  headers: Record<string, string> = { origin: "https://ktblog.dev" },
) =>
  POST(
    new Request("http://web:3000/admin/refresh", {
      method: "POST",
      headers: { host: "ktblog.dev", ...headers },
      body,
    }),
  );
const posts = JSON.stringify({ kind: "posts" });

beforeEach(() => {
  revalidateTag.mockReset();
  lookUpCurrentUser.mockReset();
  lookUpCurrentUser.mockResolvedValue({ id: 1, admin: true });
});

describe("POST /admin/refresh", () => {
  it.each(["posts", "projects", "about"])(
    "expires the %s tag at once",
    async (kind) => {
      const response = await refresh(JSON.stringify({ kind }));

      expect(response.status).toBe(204);
      expect(revalidateTag).toHaveBeenCalledExactlyOnceWith(kind, {
        expire: 0,
      });
    },
  );

  it.each([
    ["a signed-out visitor", null, 401],
    ["a signed-in reader", { id: 2, admin: false }, 403],
    ["anyone while the sign-in cannot be checked", "unavailable", 503],
  ])("refuses %s", async (_, user, status) => {
    lookUpCurrentUser.mockResolvedValue(user);

    expect((await refresh(posts)).status).toBe(status);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it.each<[string, Record<string, string>]>([
    ["no Origin", {}],
    ["a foreign Origin", { origin: "https://evil.example" }],
    ["a sibling subdomain's Origin", { origin: "https://a.ktblog.dev" }],
    ["an opaque Origin", { origin: "null" }],
  ])("refuses a request with %s", async (_, headers) => {
    expect((await refresh(posts, headers)).status).toBe(403);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it.each([
    ["another kind", JSON.stringify({ kind: "users" })],
    ["no kind", "{}"],
    ["null", "null"],
    ["a body that is not JSON", "posts?"],
  ])("rejects %s", async (_, body) => {
    expect((await refresh(body)).status).toBe(400);
    expect(revalidateTag).not.toHaveBeenCalled();
  });
});
