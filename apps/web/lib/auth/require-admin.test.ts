import { beforeEach, describe, expect, it, vi } from "vitest";

const { lookUpCurrentUser, redirect, notFound } = vi.hoisted(() => ({
  lookUpCurrentUser: vi.fn(),
  redirect: vi.fn((url: string): never => {
    throw new Error(`redirect ${url}`);
  }),
  notFound: vi.fn((): never => {
    throw new Error("not found");
  }),
}));
vi.mock("@/lib/auth/current-user", () => ({ lookUpCurrentUser }));
vi.mock("next/navigation", () => ({ redirect, notFound }));

import { requireAdmin } from "./require-admin";

describe("requireAdmin", () => {
  beforeEach(() => lookUpCurrentUser.mockReset());

  it("sends a signed-out visitor to sign-in, returning to the same page", async () => {
    lookUpCurrentUser.mockResolvedValue(null);

    await expect(requireAdmin("/admin/posts?page=2")).rejects.toThrow(
      "redirect /login?next=%2Fadmin%2Fposts%3Fpage%3D2",
    );
  });

  it("fails the page, without redirecting, when the API is unavailable", async () => {
    lookUpCurrentUser.mockResolvedValue("unavailable");

    await expect(requireAdmin("/admin/posts")).rejects.toThrow(
      "Could not check who is signed in",
    );
  });

  it("answers a signed-in reader with the 404 page", async () => {
    lookUpCurrentUser.mockResolvedValue({ id: 2, admin: false });

    await expect(requireAdmin("/admin/posts")).rejects.toThrow("not found");
  });

  it("lets the admin through", async () => {
    lookUpCurrentUser.mockResolvedValue({ id: 1, admin: true });

    await expect(requireAdmin("/admin/posts")).resolves.toEqual({
      id: 1,
      admin: true,
    });
  });
});
