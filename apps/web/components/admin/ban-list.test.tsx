import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Ban } from "@/lib/api/admin";

const read = vi.hoisted(() => vi.fn());
const mutation = vi.hoisted(() => vi.fn());
const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
const navigation = vi.hoisted(() => ({
  redirect: vi.fn((path: string) => {
    throw new Error(`redirect ${path}`);
  }),
}));
vi.mock("@/lib/api/admin", () => ({ fetchBanPage: read }));
vi.mock("@/lib/api/mutation", () => ({ apiMutation: mutation }));
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  redirect: navigation.redirect,
}));

import { BanList } from "./ban-list";

const ban = (id: number, overrides: Partial<Ban> = {}): Ban => ({
  id,
  createdAt: "2026-12-30T10:00:00Z",
  provider: "github",
  displayName: "Grace",
  ...overrides,
});

async function list(items: Ban[], page = 0, totalPages = 1) {
  read.mockResolvedValue({
    items,
    page,
    size: 10,
    totalItems: items.length,
    totalPages,
  });
  return render(await BanList({ page }));
}

const rows = () => screen.getAllByRole("row").slice(1);
const lift = (name: string) =>
  screen.getByRole<HTMLButtonElement>("button", {
    name: `Lift ban of ${name}`,
  });

describe("BanList", () => {
  beforeEach(() => {
    mutation.mockReset();
    router.push.mockReset();
    router.refresh.mockReset();
  });

  it("shows each ban, also of a deleted account", async () => {
    await list([ban(2), ban(1, { provider: "google", displayName: null })]);

    const [named, gone] = rows();
    expect(named.textContent).toContain("Grace");
    expect(named.textContent).toContain("via GitHub");
    expect(named.textContent).toContain("2026-12-30");
    expect(gone.textContent).toContain("Deleted account");
    expect(gone.textContent).toContain("via Google");
  });

  it.each([
    ["Grace", "Grace"],
    [null, "a deleted account"],
  ])("lifts the ban of %s and reads the page again", async (name, spoken) => {
    mutation.mockResolvedValue(new Response(null, { status: 204 }));
    await list([ban(5, { displayName: name })]);

    await userEvent.click(lift(spoken));

    expect(mutation).toHaveBeenCalledWith("/api/admin/bans/5", {
      method: "DELETE",
    });
    expect(router.refresh).toHaveBeenCalledOnce();
  });

  it("reads the page again when the ban is lifted already", async () => {
    mutation.mockResolvedValue(
      Response.json(
        { code: "ban_not_found" },
        {
          status: 404,
          headers: { "content-type": "application/problem+json" },
        },
      ),
    );
    await list([ban(5)]);

    await userEvent.click(lift("Grace"));

    expect(router.refresh).toHaveBeenCalledOnce();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it.each([
    [
      "the API refuses",
      () => Promise.resolve(new Response("", { status: 500 })),
    ],
    ["the request fails", () => Promise.reject(new TypeError("down"))],
  ])("says so when %s", async (_, answer) => {
    mutation.mockImplementation(answer);
    await list([ban(5)]);

    await userEvent.click(lift("Grace"));

    expect(screen.getByRole("alert").textContent).toBe(
      "Could not lift the ban. Please try again.",
    );
    expect(lift("Grace").disabled).toBe(false);
  });

  it("comes back to the same page after signing in again", async () => {
    mutation.mockResolvedValue(new Response("", { status: 401 }));
    await list([ban(5)], 1, 2);

    await userEvent.click(lift("Grace"));

    expect(router.push).toHaveBeenCalledWith(
      "/login?next=%2Fadmin%2Fcomments%2Fbans%3Fpage%3D1",
    );
  });

  it("says when nobody is banned", async () => {
    await list([], 0, 0);

    expect(screen.getByText("Nobody is banned.")).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("goes to the last page there is when past the end", async () => {
    await expect(list([], 2, 2)).rejects.toThrow(
      "redirect /admin/comments/bans?page=1",
    );
  });

  it("pages through the bans", async () => {
    await list([ban(1)], 0, 2);

    expect(
      screen.getByRole("link", { name: "Older →" }).getAttribute("href"),
    ).toBe("/admin/comments/bans?page=1");
  });
});
