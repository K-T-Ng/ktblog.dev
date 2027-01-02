import { beforeEach, describe, expect, it, vi } from "vitest";

const { lookUpCurrentUser, redirect } = vi.hoisted(() => ({
  lookUpCurrentUser: vi.fn(),
  redirect: vi.fn((url: string): never => {
    throw new Error(`redirect ${url}`);
  }),
}));
vi.mock("@/lib/auth/current-user", () => ({ lookUpCurrentUser }));
vi.mock("next/navigation", () => ({ redirect }));

import { requireUser } from "./require-user";

describe("requireUser", () => {
  beforeEach(() => lookUpCurrentUser.mockReset());

  it("sends a signed-out visitor to sign-in, returning to the same page", async () => {
    lookUpCurrentUser.mockResolvedValue(null);

    await expect(requireUser("/account")).rejects.toThrow(
      "redirect /login?next=%2Faccount",
    );
  });

  it("fails the page, without redirecting, when the API is unavailable", async () => {
    lookUpCurrentUser.mockResolvedValue("unavailable");

    await expect(requireUser("/account")).rejects.toThrow(
      "Could not check who is signed in",
    );
  });

  it("returns the signed-in user", async () => {
    lookUpCurrentUser.mockResolvedValue({ id: 2, admin: false });

    await expect(requireUser("/account")).resolves.toEqual({
      id: 2,
      admin: false,
    });
  });
});
