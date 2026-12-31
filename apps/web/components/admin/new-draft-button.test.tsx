import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { push, refresh, mutation } = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
  mutation: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));
vi.mock("@/lib/api/mutation", () => ({ apiMutation: mutation }));

import { NewDraftButton } from "./new-draft-button";

const created = () => Response.json({ id: 12 }, { status: 201 });

const problem = () =>
  Response.json(
    { status: 500, detail: "Internal error" },
    { status: 500, headers: { "Content-Type": "application/problem+json" } },
  );

describe("NewDraftButton", () => {
  beforeEach(() => {
    push.mockReset();
    refresh.mockReset();
    mutation.mockReset();
  });

  async function click() {
    const actor = userEvent.setup();
    render(<NewDraftButton kind="post" />);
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

  it("creates a project the same way", async () => {
    mutation.mockResolvedValue(created());
    render(<NewDraftButton kind="project" />);

    await userEvent.click(screen.getByRole("button", { name: "New project" }));

    await waitFor(() =>
      expect(push).toHaveBeenCalledWith("/admin/projects/12"),
    );
    expect(mutation).toHaveBeenCalledWith("/api/admin/projects", {
      method: "POST",
    });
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

  async function retry(actor: ReturnType<typeof userEvent.setup>) {
    await actor.click(await screen.findByRole("button", { name: "New post" }));
    await waitFor(() => expect(push).toHaveBeenCalledOnce());
    expect(screen.queryByRole("alert")).toBeNull();
  }

  it("says the post was not created when the API answers with a problem, then retries", async () => {
    mutation.mockResolvedValueOnce(problem()).mockResolvedValue(created());

    const actor = await click();

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Could not create the post. Please try again.",
    );
    expect(refresh).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
    await retry(actor);
  });

  it.each([
    [
      "the request times out",
      () => Promise.reject(new DOMException("timed out", "TimeoutError")),
    ],
    ["the network fails", () => Promise.reject(new TypeError("network down"))],
    [
      "the error does not come from the API",
      () =>
        Promise.resolve(
          new Response("<h1>Bad gateway</h1>", {
            status: 502,
            headers: { "Content-Type": "text/html" },
          }),
        ),
    ],
    [
      "the error has no body",
      () => Promise.resolve(new Response(null, { status: 504 })),
    ],
    [
      "the success body cannot be read",
      () => Promise.resolve(new Response('{"id":', { status: 201 })),
    ],
  ])(
    "reloads the list and says the post may exist when %s",
    async (_, answer) => {
      mutation.mockImplementationOnce(answer).mockResolvedValue(created());

      const actor = await click();

      expect((await screen.findByRole("alert")).textContent).toBe(
        "The post may have been created. Check the list before you try again.",
      );
      expect(refresh).toHaveBeenCalledOnce();
      expect(push).not.toHaveBeenCalled();
      await retry(actor);
    },
  );

  it("says the project may exist when New project gets no answer", async () => {
    mutation.mockRejectedValue(new TypeError("network down"));
    render(<NewDraftButton kind="project" />);

    await userEvent.click(screen.getByRole("button", { name: "New project" }));

    expect((await screen.findByRole("alert")).textContent).toBe(
      "The project may have been created. Check the list before you try again.",
    );
    expect(refresh).toHaveBeenCalledOnce();
  });
});
