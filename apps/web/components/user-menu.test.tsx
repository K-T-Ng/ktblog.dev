import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { initials, UserMenu, UserSummary } from "./user-menu";

const user = {
  id: 7,
  displayName: "Ada Lovelace",
  avatarUrl: "https://example.test/a.png",
  provider: "github" as const,
  admin: false,
};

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
