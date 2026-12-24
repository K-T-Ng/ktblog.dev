import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { push, mutation } = vi.hoisted(() => ({
  push: vi.fn(),
  mutation: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/lib/api/mutation", () => ({ apiMutation: mutation }));

import { NewPostButton } from "./new-post-button";

const created = () => Response.json({ id: 12 }, { status: 201 });

describe("NewPostButton", () => {
  beforeEach(() => {
    push.mockReset();
    mutation.mockReset();
  });

  async function click() {
    const actor = userEvent.setup();
    render(<NewPostButton />);
    await actor.click(screen.getByRole("button", { name: "New post" }));
    return actor;
  }

  it("creates a draft and opens it", async () => {
    mutation.mockResolvedValue(created());

    await click();

    await waitFor(() => expect(push).toHaveBeenCalledWith("/admin/posts/12"));
    expect(mutation).toHaveBeenCalledWith("/api/admin/posts", {
      method: "POST",
    });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("cannot be pressed again while the draft is being created", async () => {
    let answer: (response: Response) => void = () => {};
    mutation.mockReturnValue(new Promise((resolve) => (answer = resolve)));

    await click();

    const button = screen.getByRole("button", { name: "Creating…" });
    expect(button.hasAttribute("disabled")).toBe(true);
    // React holds every later transition back while one is pending, so the
    // request must be answered before the next test.
    await act(async () => answer(created()));
  });

  it.each([
    ["is rejected", () => Promise.resolve(new Response(null, { status: 500 }))],
    ["does not arrive", () => Promise.reject(new TypeError("network down"))],
  ])(
    "shows the failure when the request %s, then retries",
    async (_, failure) => {
      mutation.mockImplementationOnce(failure).mockResolvedValue(created());

      const actor = await click();

      expect((await screen.findByRole("alert")).textContent).toMatch(
        /could not create/i,
      );
      expect(push).not.toHaveBeenCalled();
      await actor.click(
        await screen.findByRole("button", { name: "New post" }),
      );
      await waitFor(() => expect(push).toHaveBeenCalledOnce());
      expect(screen.queryByRole("alert")).toBeNull();
    },
  );
});
