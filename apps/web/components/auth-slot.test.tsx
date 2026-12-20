import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const current = vi.hoisted(() => ({ user: null as unknown }));
vi.mock("@/lib/auth/current-user", () => ({
  getCurrentUser: async () => current.user,
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ refresh: vi.fn() }),
}));

import { AuthSlot } from "./auth-slot";

describe("AuthSlot", () => {
  it("renders the sign-in link for signed-out readers", async () => {
    current.user = null;

    expect(renderToStaticMarkup(await AuthSlot())).toContain("Sign in");
  });

  it("renders the account menu for signed-in readers", async () => {
    current.user = {
      id: 1,
      displayName: "Ada",
      avatarUrl: null,
      provider: "google",
      admin: false,
    };

    expect(renderToStaticMarkup(await AuthSlot())).toContain(
      'aria-label="Account menu for Ada"',
    );
  });
});
