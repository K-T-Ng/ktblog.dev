import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mutation = vi.hoisted(() => vi.fn());
const router = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn() }));
vi.mock("@/lib/api/mutation", () => ({ apiMutation: mutation }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import { LikeButton } from "./like-button";

// The server's answer, which `router.refresh()` brings to the button.
function Page({ liked = false, likeCount = 12 }) {
  const [server, setServer] = useState({ liked, likeCount });
  router.refresh.mockImplementation(() =>
    setServer({
      liked: !server.liked,
      likeCount: server.likeCount + (server.liked ? -1 : 1),
    }),
  );
  return <LikeButton slug="outbox" signedIn {...server} />;
}

const button = () =>
  screen.getByRole("button", { name: /^Like this post, \d+ likes?$/ });
const noContent = () => new Response(null, { status: 204 });

describe("LikeButton", () => {
  beforeEach(() => {
    mutation.mockReset();
    router.refresh.mockReset();
    router.push.mockReset();
  });

  it("likes at once, before the API answers", async () => {
    const answer = Promise.withResolvers<Response>();
    mutation.mockReturnValue(answer.promise);
    render(<Page />);

    await userEvent.click(button());

    expect(button().getAttribute("aria-pressed")).toBe("true");
    expect(button().textContent).toBe("Liked · 13");
    expect(mutation).toHaveBeenCalledWith("/api/posts/outbox/like", {
      method: "PUT",
    });

    await act(async () => answer.resolve(noContent()));

    expect(router.refresh).toHaveBeenCalledOnce();
    expect(button().textContent).toBe("Liked · 13");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("removes the like when pressed again", async () => {
    mutation.mockResolvedValue(noContent());
    render(<Page liked likeCount={1} />);

    await userEvent.click(button());

    expect(mutation).toHaveBeenCalledWith("/api/posts/outbox/like", {
      method: "DELETE",
    });
    expect(button().getAttribute("aria-pressed")).toBe("false");
    expect(button().textContent).toBe("Like · 0");
  });

  it("sends one request while the first is on its way", async () => {
    const answer = Promise.withResolvers<Response>();
    mutation.mockReturnValue(answer.promise);
    render(<Page />);

    await userEvent.click(button());
    await userEvent.click(button());

    expect(mutation).toHaveBeenCalledOnce();
    await act(async () => answer.resolve(noContent()));
  });

  it.each([
    [
      "the API refuses",
      () => Promise.resolve(new Response(null, { status: 500 })),
    ],
    ["the request fails", () => Promise.reject(new TypeError("down"))],
  ])("returns to its state with a message when %s", async (_, answer) => {
    mutation.mockImplementation(answer);
    render(<Page />);

    await userEvent.click(button());

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Could not save your like. Please try again.",
    );
    expect(button().getAttribute("aria-pressed")).toBe("false");
    expect(button().textContent).toBe("Like · 12");
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("drops the message when the next press works", async () => {
    mutation
      .mockResolvedValueOnce(new Response(null, { status: 500 }))
      .mockResolvedValueOnce(noContent());
    render(<Page />);

    await userEvent.click(button());
    await screen.findByRole("alert");
    await userEvent.click(button());

    expect(screen.queryByRole("alert")).toBeNull();
    expect(button().textContent).toBe("Liked · 13");
  });

  it("reads the page again when the reader has been banned meanwhile", async () => {
    mutation.mockResolvedValue(
      Response.json(
        { code: "user_banned" },
        {
          status: 403,
          headers: { "content-type": "application/problem+json" },
        },
      ),
    );
    router.refresh.mockImplementation(() => {});
    render(<LikeButton slug="outbox" signedIn liked={false} likeCount={12} />);

    await userEvent.click(button());

    expect((await screen.findByRole("alert")).textContent).toBe(
      "You can't comment on this site.",
    );
    expect(router.refresh).toHaveBeenCalledOnce();
  });

  it("sends a reader whose session has ended to sign-in and back", async () => {
    mutation.mockResolvedValue(new Response(null, { status: 401 }));
    render(<Page />);

    await userEvent.click(button());

    expect(router.push).toHaveBeenCalledWith("/login?next=%2Fposts%2Foutbox");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(mutation).toHaveBeenCalledOnce();
  });

  it("is a link to sign-in, and back to the post, when signed out", () => {
    render(
      <LikeButton slug="outbox" signedIn={false} liked={false} likeCount={1} />,
    );

    const link = screen.getByRole("link", {
      name: "Sign in to like this post, 1 like",
    });
    expect(link.getAttribute("href")).toBe("/login?next=%2Fposts%2Foutbox");
    expect(link.textContent).toBe("Like · 1");
    expect(screen.queryByRole("button")).toBeNull();
  });
});
