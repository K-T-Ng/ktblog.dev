import { afterEach, describe, expect, it, vi } from "vitest";

import { refreshPublicContent } from "./refresh-public-content";

const fetched = vi.fn<typeof fetch>();
vi.stubGlobal("fetch", fetched);
afterEach(() => fetched.mockReset());

describe("refreshPublicContent", () => {
  it("asks the route handler to expire the kind", async () => {
    fetched.mockResolvedValue(new Response(null, { status: 204 }));

    await refreshPublicContent("about");

    expect(fetched).toHaveBeenCalledExactlyOnceWith("/admin/refresh", {
      method: "POST",
      body: JSON.stringify({ kind: "about" }),
      signal: expect.any(AbortSignal),
    });
  });

  it.each([401, 403, 503])("fails when the answer is %i", async (status) => {
    fetched.mockResolvedValue(new Response(null, { status }));

    await expect(refreshPublicContent("posts")).rejects.toThrow();
  });
});
