import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect, useState, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { refresh, mutation } = vi.hoisted(() => ({
  refresh: vi.fn(),
  mutation: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
  usePathname: () => "/posts",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/api/mutation", () => ({ apiMutation: mutation }));

beforeEach(() => {
  refresh.mockReset();
  mutation.mockReset();
});

import { SignInLink } from "./sign-in-link";
import { UserMenu, UserSummary } from "./user-menu";
import { initials } from "@/lib/initials";

const user = {
  id: 7,
  displayName: "Ada Lovelace",
  avatarUrl: "https://example.test/a.png",
  provider: "github" as const,
  admin: false,
};

// Stands in for the server-rendered AuthSlot: router.refresh() re-renders the
// header, which then shows Sign in because the session is gone.
function Header() {
  const [signedIn, setSignedIn] = useState(true);
  useEffect(() => {
    refresh.mockImplementation(() => setSignedIn(false));
  }, []);
  return signedIn ? <UserMenu user={user} /> : <SignInLink />;
}

describe("initials", () => {
  it.each([
    ["Ada Lovelace", "AL"],
    ["ada", "A"],
    ["Ada Augusta King", "AA"],
    ["  ", "?"],
  ])("turns %j into %j", (name, expected) => {
    expect(initials(name)).toBe(expected);
  });
});

describe("UserMenu", () => {
  it("labels the trigger with the user's name and renders a 36px avatar", () => {
    const html = renderToStaticMarkup(<UserMenu user={user} />);

    expect(html).toContain('aria-label="Account menu for Ada Lovelace"');
    expect(html).toContain("size-9");
  });

  it("falls back to initials when there is no avatar image", () => {
    const html = renderToStaticMarkup(
      <UserMenu user={{ ...user, avatarUrl: null }} />,
    );

    expect(html).toContain(">AL<");
  });
});

describe("UserSummary", () => {
  it("shows name then provider, with no Admin badge for readers", () => {
    const html = renderToStaticMarkup(<UserSummary user={user} />);

    expect(html).not.toContain("Admin");
    expect(html.indexOf("Ada Lovelace")).toBeLessThan(
      html.indexOf("via GitHub"),
    );
  });

  it("shows the Admin badge between name and provider for the admin", () => {
    const html = renderToStaticMarkup(
      <UserSummary user={{ ...user, admin: true, provider: "google" }} />,
    );

    expect(html.indexOf("Ada Lovelace")).toBeLessThan(html.indexOf("Admin"));
    expect(html.indexOf("Admin")).toBeLessThan(html.indexOf("via Google"));
  });
});

describe("UserMenu sign out", () => {
  async function openAndSignOut(ui: ReactElement = <UserMenu user={user} />) {
    const actor = userEvent.setup();
    render(ui);
    await actor.click(
      screen.getByRole("button", { name: "Account menu for Ada Lovelace" }),
    );
    await actor.click(
      await screen.findByRole("menuitem", { name: "Sign out" }),
    );
    return actor;
  }

  it("refreshes the page and the header then shows Sign in after a successful sign out", async () => {
    mutation.mockResolvedValue(new Response(null, { status: 204 }));

    await openAndSignOut(<Header />);

    expect(await screen.findByRole("link", { name: "Sign in" })).toBeTruthy();
    expect(refresh).toHaveBeenCalledOnce();
    expect(mutation).toHaveBeenCalledWith("/api/auth/logout", {
      method: "POST",
    });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("links the admin, and only the admin, to the admin area", async () => {
    const actor = userEvent.setup();
    const trigger = { name: "Account menu for Ada Lovelace" };
    const { unmount } = render(<UserMenu user={{ ...user, admin: true }} />);
    await actor.click(screen.getByRole("button", trigger));

    const link = await screen.findByRole("menuitem", { name: "Admin" });
    expect(link.getAttribute("href")).toBe("/admin");

    unmount();
    render(<UserMenu user={user} />);
    await actor.click(screen.getByRole("button", trigger));
    await screen.findByRole("menuitem", { name: "Sign out" });
    expect(screen.queryByRole("menuitem", { name: "Admin" })).toBeNull();
  });

  it("links to the account page", async () => {
    const actor = userEvent.setup();
    render(<UserMenu user={user} />);
    await actor.click(
      screen.getByRole("button", { name: "Account menu for Ada Lovelace" }),
    );

    const link = await screen.findByRole("menuitem", { name: "Account" });
    expect(link.getAttribute("href")).toBe("/account");
  });

  it("clears the failure when a retry succeeds", async () => {
    mutation
      .mockResolvedValueOnce(new Response(null, { status: 500 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    const actor = await openAndSignOut();
    await screen.findByRole("alert");
    await actor.click(screen.getByRole("menuitem", { name: "Sign out" }));

    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows the failure inside the menu when sign out is rejected", async () => {
    mutation.mockResolvedValue(new Response(null, { status: 500 }));

    await openAndSignOut();

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/sign out failed/i);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("shows the failure when the request itself fails", async () => {
    mutation.mockRejectedValue(new TypeError("network down"));

    await openAndSignOut();

    expect((await screen.findByRole("alert")).textContent).toMatch(
      /sign out failed/i,
    );
  });
});
