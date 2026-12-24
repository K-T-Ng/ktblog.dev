import { beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentUser, redirect, notFound } = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  redirect: vi.fn((url: string): never => {
    throw new Error(`redirect ${url}`);
  }),
  notFound: vi.fn((): never => {
    throw new Error("not found");
  }),
}));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser }));
vi.mock("next/navigation", () => ({ redirect, notFound }));

import { requireAdmin } from "./require-admin";

describe("requireAdmin", () => {
  beforeEach(() => getCurrentUser.mockReset());

  it("sends a signed-out visitor to sign-in, returning to the same page", async () => {
    getCurrentUser.mockResolvedValue(null);

    await expect(requireAdmin("/admin/posts?page=2")).rejects.toThrow(
      "redirect /login?next=%2Fadmin%2Fposts%3Fpage%3D2",
    );
  });

  it("answers a signed-in reader with the 404 page", async () => {
    getCurrentUser.mockResolvedValue({ id: 2, admin: false });

    await expect(requireAdmin("/admin/posts")).rejects.toThrow("not found");
  });

  it("lets the admin through", async () => {
    getCurrentUser.mockResolvedValue({ id: 1, admin: true });

    await expect(requireAdmin("/admin/posts")).resolves.toBeUndefined();
  });
});
