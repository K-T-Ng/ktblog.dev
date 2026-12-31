import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useFakeRequestTimeouts } from "@/test-utils/fake-request-timeouts";

const { refresh, mutation, refreshPublicContent } = vi.hoisted(() => ({
  refresh: vi.fn(),
  mutation: vi.fn(),
  refreshPublicContent: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/lib/api/mutation", () => ({ apiMutation: mutation }));
vi.mock("@/lib/admin/refresh-public-content", () => ({ refreshPublicContent }));

import { ProjectTable } from "./project-table";

const base = { changedAt: "2026-12-22T10:00:00Z", status: "draft" as const };
const alpha = { ...base, id: 1, name: "Alpha" };
const beta = { ...base, id: 2, name: "" };
const gamma = {
  ...base,
  id: 3,
  name: "Gamma",
  status: "published_with_changes" as const,
};

const moved = () => new Response(null, { status: 204 });
const button = (name: string) => screen.getByRole("button", { name });
const isDisabled = (name: string) =>
  button(name).getAttribute("aria-disabled") === "true" ||
  button(name).hasAttribute("disabled");

describe("ProjectTable", () => {
  beforeEach(() => {
    refresh.mockReset();
    mutation.mockReset().mockImplementation(async () => moved());
    refreshPublicContent.mockReset().mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const show = (position: { first?: boolean; last?: boolean } = {}) =>
    render(
      <ProjectTable
        projects={[alpha, beta, gamma]}
        startsList={position.first ?? true}
        endsList={position.last ?? true}
      />,
    );

  it("lists name, status and last change in the given order", () => {
    show();

    const [, first, second, third] = screen.getAllByRole("row");
    expect(first.textContent).toContain("Alpha");
    expect(first.textContent).toContain("Draft");
    expect(first.textContent).toContain("2026-12-22");
    expect(second.textContent).toContain("Untitled");
    expect(third.textContent).toContain("Unpublished changes");
    expect(
      within(second).getByRole("button", { name: "Move Untitled up" }),
    ).toBeTruthy();
  });

  it("links every name to its editor", () => {
    show();

    const links = screen.getAllByRole("link");
    expect(
      links.map((link) => [link.textContent, link.getAttribute("href")]),
    ).toEqual([
      ["Alpha", "/admin/projects/1"],
      ["Untitled", "/admin/projects/2"],
      ["Gamma", "/admin/projects/3"],
    ]);
  });

  it("disables the moves past either end of the list", () => {
    show();

    expect(isDisabled("Move Alpha up")).toBe(true);
    expect(isDisabled("Move Alpha down")).toBe(false);
    expect(isDisabled("Move Gamma up")).toBe(false);
    expect(isDisabled("Move Gamma down")).toBe(true);
  });

  it("can move past the edge of a page that is not an end of the list", () => {
    show({ first: false, last: false });

    expect(isDisabled("Move Alpha up")).toBe(false);
    expect(isDisabled("Move Gamma down")).toBe(false);
  });

  it.each([
    ["{Enter}", "Move Gamma up", 3, "up"],
    [" ", "Move Alpha down", 1, "down"],
  ])(
    "moves with the key %j, then refreshes the public pages and the list",
    async (key, name, id, direction) => {
      const actor = userEvent.setup();
      show();

      button(name).focus();
      await actor.keyboard(key);

      expect(mutation).toHaveBeenCalledExactlyOnceWith(
        `/api/admin/projects/${id}/position`,
        { method: "PUT", body: { direction } },
      );
      expect(refreshPublicContent).toHaveBeenCalledExactlyOnceWith("projects");
      expect(refresh).toHaveBeenCalledOnce();
      expect(screen.queryByRole("alert")).toBeNull();
    },
  );

  it("disables every move while one runs and keeps the focus", async () => {
    let answer: (response: Response) => void = () => {};
    mutation.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const actor = userEvent.setup();
    show();

    await actor.click(button("Move Gamma up"));
    await actor.click(button("Move Alpha down"));
    button("Move Gamma up").focus();

    for (const each of screen.getAllByRole("button")) {
      expect(isDisabled(each.getAttribute("aria-label")!)).toBe(true);
    }
    // jsdom keeps the focus on a `disabled` button, unlike browsers, so the
    // attribute itself must be absent.
    expect(document.activeElement).toBe(button("Move Gamma up"));
    expect(button("Move Gamma up").hasAttribute("disabled")).toBe(false);
    expect(mutation).toHaveBeenCalledOnce();
    // React holds every later transition back while one is pending.
    await act(async () => answer(moved()));
    expect(isDisabled("Move Alpha down")).toBe(false);
  });

  it.each([
    ["is rejected", () => Promise.resolve(new Response(null, { status: 500 }))],
    ["does not arrive", () => Promise.reject(new TypeError("network down"))],
  ])("shows the failure when the move %s", async (_, failure) => {
    mutation.mockImplementationOnce(failure);
    const actor = userEvent.setup();
    show();

    await actor.click(button("Move Gamma up"));

    expect((await screen.findByRole("alert")).textContent).toMatch(
      /could not move Gamma/i,
    );
    expect(refreshPublicContent).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();

    await actor.click(button("Move Gamma up"));
    expect(screen.queryByText(/could not move/i)).toBeNull();
  });

  it("warns when the public pages were not refreshed, and retries", async () => {
    refreshPublicContent.mockRejectedValueOnce(new Error("offline"));
    const actor = userEvent.setup();
    show();

    await actor.click(button("Move Gamma up"));

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Moved, but readers may see the old version for up to 5 minutes.",
    );
    expect(refresh).toHaveBeenCalledOnce();

    await actor.click(button("Retry"));

    expect(refreshPublicContent).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("ends a move whose refresh hangs after the timeout, with the notice", async () => {
    vi.useFakeTimers();
    useFakeRequestTimeouts();
    const actual = await vi.importActual<
      typeof import("@/lib/admin/refresh-public-content")
    >("@/lib/admin/refresh-public-content");
    refreshPublicContent.mockImplementation(actual.refreshPublicContent);
    vi.stubGlobal("fetch", (_: string, { signal }: RequestInit) => {
      return new Promise((_, reject) => {
        signal?.addEventListener("abort", () => reject(signal.reason));
      });
    });
    show();

    await act(async () => fireEvent.click(button("Move Gamma up")));
    expect(isDisabled("Move Alpha down")).toBe(true);
    await act(() => vi.advanceTimersByTimeAsync(15_000));

    expect(screen.getByRole("alert").textContent).toContain(
      "Moved, but readers may see the old version for up to 5 minutes.",
    );
    expect(isDisabled("Move Alpha down")).toBe(false);
    expect(refresh).toHaveBeenCalledOnce();
  });
});
