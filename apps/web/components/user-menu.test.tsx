import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { refresh, mutation } = vi.hoisted(() => ({
  refresh: vi.fn(),
  mutation: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/lib/api/mutation", () => ({ apiMutation: mutation }));

beforeEach(() => {
  refresh.mockReset();
  mutation.mockReset();
});

import { initials, UserMenu, UserSummary } from "./user-menu";

const user = {
  id: 7,
  displayName: "Ada Lovelace",
  avatarUrl: "https://example.test/a.png",
  provider: "github" as const,
  admin: false,
};

const user_ = user;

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
  async function openAndSignOut() {
    const user = userEvent.setup();
    render(<UserMenu user={user_} />);
    await user.click(
      screen.getByRole("button", { name: "Account menu for Ada Lovelace" }),
    );
    await user.click(await screen.findByRole("menuitem", { name: "Sign out" }));
  }

  it("refreshes the page after a successful sign out", async () => {
    mutation.mockResolvedValue(new Response(null, { status: 204 }));

    await openAndSignOut();

    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    expect(mutation).toHaveBeenCalledWith("/api/auth/logout", {
      method: "POST",
    });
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
