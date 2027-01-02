import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mutation = vi.hoisted(() => vi.fn());
const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("@/lib/api/mutation", () => ({ apiMutation: mutation }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import { DeleteAccount } from "./delete-account";

const replace = vi.fn();

const dialog = () => screen.queryByRole("alertdialog");
const button = (name: string) =>
  screen.getByRole<HTMLButtonElement>("button", { name });

async function ask() {
  const actor = userEvent.setup();
  render(<DeleteAccount providerName="GitHub" />);
  await actor.click(button("Delete account"));
  return actor;
}

async function confirm() {
  const actor = await ask();
  await actor.click(button("Delete account"));
  return actor;
}

describe("DeleteAccount", () => {
  beforeEach(() => {
    mutation.mockReset();
    router.push.mockReset();
    replace.mockReset();
    vi.stubGlobal("location", { replace });
  });

  it("asks before it deletes, saying what stays for a banned user", async () => {
    await ask();

    expect(dialog()?.textContent).toContain("Delete your account?");
    expect(dialog()?.textContent).toContain("This cannot be undone.");
    expect(dialog()?.textContent).toContain(
      "If you were banned, your GitHub user id stays on the ban list.",
    );
    expect(mutation).not.toHaveBeenCalled();
  });

  it("deletes nothing when the reader cancels", async () => {
    const actor = await ask();

    await actor.click(button("Cancel"));

    await waitFor(() => expect(dialog()).toBeNull());
    expect(mutation).not.toHaveBeenCalled();
  });

  it("deletes the user and loads the home page afresh", async () => {
    mutation.mockResolvedValue(new Response(null, { status: 204 }));

    await confirm();

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
    expect(mutation).toHaveBeenCalledWith("/api/auth/me", {
      method: "DELETE",
    });
  });

  it("stays in its deleting state until the home page has loaded", async () => {
    mutation.mockResolvedValue(new Response(null, { status: 204 }));

    await confirm();

    await waitFor(() => expect(replace).toHaveBeenCalledOnce());
    expect(button("Deleting…").disabled).toBe(true);
    expect(button("Cancel").disabled).toBe(true);
  });

  it("sends a reader whose session has ended to sign-in", async () => {
    mutation.mockResolvedValue(new Response(null, { status: 401 }));

    await confirm();

    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith("/login?next=%2Faccount"),
    );
    expect(replace).not.toHaveBeenCalled();
  });

  it.each([
    [
      "the API refuses",
      () => Promise.resolve(new Response(null, { status: 500 })),
    ],
    ["the request fails", () => Promise.reject(new TypeError("network down"))],
  ])("shows the failure when %s, and can be tried again", async (_, answer) => {
    mutation.mockImplementationOnce(answer);
    mutation.mockResolvedValue(new Response(null, { status: 204 }));

    const actor = await confirm();

    expect((await screen.findByRole("alert")).textContent).toMatch(
      /could not delete your account/i,
    );
    expect(replace).not.toHaveBeenCalled();

    await actor.click(button("Delete account"));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
  });
});
