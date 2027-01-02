import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mutation = vi.hoisted(() => vi.fn());
const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("@/lib/api/mutation", () => ({ apiMutation: mutation }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import { PauseSwitch } from "./pause-switch";

const toggle = () => screen.getByRole("switch", { name: "Pause comments" });
const noContent = () => new Response(null, { status: 204 });

describe("PauseSwitch", () => {
  beforeEach(() => {
    mutation.mockReset();
    router.push.mockReset();
    router.refresh.mockReset();
  });

  it.each([
    [false, true],
    [true, false],
  ])("flips the pause from %s and reads the page again", async (from, to) => {
    mutation.mockResolvedValue(noContent());
    render(<PauseSwitch paused={from} returnPath="/admin/comments" />);
    expect(toggle().getAttribute("aria-checked")).toBe(String(from));

    await userEvent.click(toggle());

    expect(mutation).toHaveBeenCalledWith("/api/admin/comment-settings", {
      method: "PUT",
      body: { paused: to },
    });
    expect(router.refresh).toHaveBeenCalledOnce();
  });

  it("shows the new position at once and takes no second flip while saving", async () => {
    const answer = Promise.withResolvers<Response>();
    mutation.mockReturnValue(answer.promise);
    render(<PauseSwitch paused={false} returnPath="/admin/comments" />);

    await userEvent.click(toggle());
    await userEvent.click(toggle());

    expect(toggle().getAttribute("aria-checked")).toBe("true");
    expect(mutation).toHaveBeenCalledOnce();
    await act(async () => answer.resolve(noContent()));
  });

  it.each([
    [
      "the API refuses",
      () => Promise.resolve(new Response("", { status: 500 })),
    ],
    ["the request fails", () => Promise.reject(new Error("offline"))],
  ])("returns to where it was and says so when %s", async (_, answer) => {
    mutation.mockImplementation(answer);
    render(<PauseSwitch paused={false} returnPath="/admin/comments" />);

    await userEvent.click(toggle());

    expect(screen.getByRole("alert").textContent).toBe(
      "Could not change the pause. Please try again.",
    );
    expect(toggle().getAttribute("aria-checked")).toBe("false");
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("sends an expired session to sign in and back", async () => {
    mutation.mockResolvedValue(new Response("", { status: 401 }));
    render(<PauseSwitch paused={false} returnPath="/admin/comments?page=2" />);

    await userEvent.click(toggle());

    expect(router.push).toHaveBeenCalledWith(
      "/login?next=%2Fadmin%2Fcomments%3Fpage%3D2",
    );
  });
});
