import { beforeEach, describe, expect, it, vi } from "vitest";

const { updateTag, getCurrentUser } = vi.hoisted(() => ({
  updateTag: vi.fn(),
  getCurrentUser: vi.fn(),
}));
vi.mock("next/cache", () => ({ updateTag }));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser }));

import { refreshPublicContent } from "./actions";

beforeEach(() => vi.clearAllMocks());

describe("refreshPublicContent", () => {
  it("expires the tag of the kind for the admin", async () => {
    getCurrentUser.mockResolvedValue({ admin: true });

    await refreshPublicContent("posts");

    expect(updateTag).toHaveBeenCalledExactlyOnceWith("posts");
  });

  it.each([null, { admin: false }])(
    "refuses and expires nothing for %j",
    async (user) => {
      getCurrentUser.mockResolvedValue(user);

      await expect(refreshPublicContent("posts")).rejects.toThrow();
      expect(updateTag).not.toHaveBeenCalled();
    },
  );
});
