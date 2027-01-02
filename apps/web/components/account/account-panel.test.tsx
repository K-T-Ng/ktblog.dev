import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));

import { AccountPanel } from "./account-panel";

const reader = {
  id: 7,
  displayName: "Ada Lovelace",
  avatarUrl: null,
  provider: "github" as const,
  admin: false,
};

describe("AccountPanel", () => {
  it("shows the avatar, name and provider", () => {
    render(<AccountPanel user={reader} />);

    // Hidden from screen readers, which read the name next to it.
    expect(screen.getByText("AL").getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByText("Ada Lovelace")).toBeTruthy();
    expect(screen.getByText("via GitHub")).toBeTruthy();
    expect(screen.queryByText("Admin")).toBeNull();
  });

  it("offers a reader to delete the account, and links to Privacy", () => {
    render(<AccountPanel user={reader} />);

    expect(screen.getByRole("button", { name: "Delete account" })).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Privacy" }).getAttribute("href"),
    ).toBe("/privacy");
  });

  it("offers the admin no delete button", () => {
    render(<AccountPanel user={{ ...reader, admin: true }} />);

    expect(screen.queryByRole("button")).toBeNull();
    expect(
      screen.getByText("The admin account cannot be deleted here."),
    ).toBeTruthy();
  });
});
