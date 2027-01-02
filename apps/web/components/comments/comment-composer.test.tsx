import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mutation = vi.hoisted(() => vi.fn());
const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("@/lib/api/mutation", () => ({ apiMutation: mutation }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import { CommentComposer } from "./comment-composer";

const composer = (props: object = {}) =>
  render(<CommentComposer slug="outbox" name="Ada Lovelace" {...props} />);

const box = () => screen.getByRole<HTMLTextAreaElement>("textbox");
const send = (name = "Comment") =>
  screen.getByRole<HTMLButtonElement>("button", { name });
const created = (id: number) => Response.json({ id }, { status: 201 });
const problem = (status: number, extra: object = {}) =>
  Response.json(
    { title: "Problem", status, detail: "No.", ...extra },
    { status, headers: { "content-type": "application/problem+json" } },
  );

describe("CommentComposer", () => {
  beforeEach(() => {
    sessionStorage.clear();
    mutation.mockReset();
    router.push.mockReset();
  });

  it("says under which name the comment is published", () => {
    composer();

    expect(screen.getByText("Ada Lovelace").parentElement?.textContent).toBe(
      "Commenting publicly as Ada Lovelace · Markdown supported",
    );
  });

  it("cannot send a blank comment", async () => {
    composer();

    expect(send().disabled).toBe(true);
    await userEvent.type(box(), "  ");
    expect(send().disabled).toBe(true);
    expect(box().maxLength).toBe(2000);
  });

  it("counts the characters from 1,800 on", async () => {
    composer();

    await userEvent.click(box());
    await userEvent.paste("a".repeat(1799));
    expect(screen.queryByText(/2,000/)).toBeNull();

    await userEvent.type(box(), "a");
    expect(screen.getByText(/1,800 \/ 2,000/)).toBeTruthy();
  });

  it("posts the text, forgets it and opens the page at the new comment", async () => {
    const answer = Promise.withResolvers<Response>();
    mutation.mockReturnValue(answer.promise);
    composer();

    await userEvent.type(box(), "Nice post");
    await userEvent.click(send());

    expect(mutation).toHaveBeenCalledExactlyOnceWith(
      "/api/posts/outbox/comments",
      { method: "POST", body: { body: "Nice post" } },
    );
    expect(send("Sending…").disabled).toBe(true);
    expect(box().readOnly).toBe(true);

    await act(async () => answer.resolve(created(42)));

    expect(router.push).toHaveBeenCalledWith(
      "/posts/outbox?through=42#comment-42",
    );
    expect(box().value).toBe("");
    expect(sessionStorage.length).toBe(0);
  });

  it.each([
    ["the API refuses", () => Promise.resolve(problem(500))],
    ["the request fails", () => Promise.reject(new TypeError("down"))],
  ])("keeps the text with a message when %s", async (_, answer) => {
    mutation.mockImplementation(answer);
    composer();

    await userEvent.type(box(), "Nice post");
    await userEvent.click(send());

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Could not send your comment. Your text is still here, please try again.",
    );
    expect(box().value).toBe("Nice post");
    expect(send().disabled).toBe(false);
    expect(router.push).not.toHaveBeenCalled();
  });

  it.each([
    [20, "1 minute"],
    [240, "4 minutes"],
    [241, "5 minutes"],
    [3660, "1 hour and 1 minute"],
    [86400, "24 hours"],
  ])("tells a wait of %i seconds as %s", async (retryAfterSeconds, wait) => {
    mutation.mockResolvedValue(
      problem(429, { code: "rate_limited", retryAfterSeconds }),
    );
    composer();

    await userEvent.type(box(), "Again");
    await userEvent.click(send());

    expect((await screen.findByRole("alert")).textContent).toBe(
      `You can comment again in ${wait}. Your text is kept.`,
    );
    expect(box().value).toBe("Again");
  });

  it("says when the answered comment is gone", async () => {
    mutation.mockResolvedValue(problem(404, { code: "comment_not_found" }));
    composer({ replyToId: 7 });

    await userEvent.type(box(), "Yes");
    await userEvent.click(send("Reply"));

    expect((await screen.findByRole("alert")).textContent).toBe(
      "The comment you are replying to has been deleted. Your text is kept.",
    );
  });

  it.each([
    [{}, "Comment", "/login?next=%2Fposts%2Foutbox%23comments"],
    [
      { replyToId: 7 },
      "Reply",
      "/login?next=%2Fposts%2Foutbox%3Fthrough%3D7%23comment-7",
    ],
  ])(
    "sends a reader whose session has ended to sign-in and back (%j)",
    async (props, button, signIn) => {
      mutation.mockResolvedValue(problem(401));
      composer(props);

      await userEvent.type(box(), "Still here");
      await userEvent.click(send(button));

      expect(router.push).toHaveBeenCalledWith(signIn);
      expect(mutation).toHaveBeenCalledOnce();
      expect(box().value).toBe("Still here");
    },
  );

  it("has the unsent text again after the page is loaded anew", async () => {
    const first = composer();
    await userEvent.type(box(), "Half a thought");
    first.unmount();

    const reply = composer({ replyToId: 7 });
    expect(box().value).toBe("");
    reply.unmount();
    composer();

    expect(box().value).toBe("Half a thought");
  });

  it("names the comment a reply answers", async () => {
    mutation.mockResolvedValue(created(9));
    composer({ replyToId: 7 });

    await userEvent.type(box(), "Yes");
    await userEvent.click(send("Reply"));

    expect(mutation).toHaveBeenCalledWith("/api/posts/outbox/comments", {
      method: "POST",
      body: { body: "Yes", replyToId: 7 },
    });
  });

  it.each([
    ["a new comment", {}, "Comment"],
    ["an edit", { editing: { commentId: 7, source: "Old" } }, "Save"],
  ])(
    "says that comments are paused when %s meets the pause",
    async (_, props, verb) => {
      mutation.mockResolvedValue(problem(403, { code: "comments_paused" }));
      composer(props);

      await userEvent.type(box(), "New");
      await userEvent.click(send(verb));

      expect(screen.getByRole("alert").textContent).toBe(
        "Comments are paused. Your text is kept.",
      );
    },
  );

  it.each([
    ["a new comment", {}, "Comment"],
    ["an edit", { editing: { commentId: 7, source: "Old" } }, "Save"],
  ])("tells a reader banned meanwhile, when %s", async (_, props, verb) => {
    mutation.mockResolvedValue(problem(403, { code: "user_banned" }));
    composer(props);

    await userEvent.type(box(), "New");
    await userEvent.click(send(verb));

    expect(screen.getByRole("alert").textContent).toBe(
      "You can't comment on this site. Your text is kept.",
    );
  });
});
