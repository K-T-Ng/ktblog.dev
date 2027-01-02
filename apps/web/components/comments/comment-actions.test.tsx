import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { use, useState, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mutation = vi.hoisted(() => vi.fn());
const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("@/lib/api/mutation", () => ({ apiMutation: mutation }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import { CommentActions } from "./comment-actions";

const actions = (props: object = {}) =>
  render(
    <CommentActions
      slug="outbox"
      commentId={7}
      commenterName="Grace"
      name="Ada"
      mine={false}
      source={null}
      canReply
      canDelete={false}
      {...props}
    >
      <p>Rendered text</p>
    </CommentActions>,
  );
// Like the real `router.refresh()`, React shows nothing of it until the new
// page has arrived.
function slowRefresh(comment: (text: string) => ReactNode) {
  const page = Promise.withResolvers<string>();
  let show: (next: Promise<string>) => void;
  function Page() {
    const [shown, setShown] = useState<Promise<string> | string>("Old text");
    show = setShown;
    return comment(typeof shown === "string" ? shown : use(shown));
  }
  router.refresh.mockImplementation(() => show(page.promise));
  return {
    Page,
    arrive: (text: string) => act(async () => page.resolve(text)),
  };
}
const own = { mine: true, source: "Old **text**", canDelete: true };
const button = (name: string) =>
  screen.getByRole<HTMLButtonElement>("button", { name });
const dialog = () => screen.queryByRole("alertdialog");
const problem = (status: number, extra: object = {}) =>
  Response.json(
    { title: "Problem", status, detail: "No.", ...extra },
    { status, headers: { "content-type": "application/problem+json" } },
  );
const noContent = () => new Response(null, { status: 204 });

const reply = () => screen.getByRole("button", { name: "Reply to Grace" });
const box = () => screen.queryByRole<HTMLTextAreaElement>("textbox");

describe("CommentActions", () => {
  beforeEach(() => {
    sessionStorage.clear();
    mutation.mockReset();
    router.push.mockReset();
    router.refresh.mockReset();
  });

  it("opens a reply box under the comment, ready to type", async () => {
    actions();
    expect(box()).toBeNull();

    await userEvent.click(reply());

    expect(screen.getByRole("textbox", { name: "Your reply" })).toBe(
      document.activeElement,
    );
  });

  it("keeps the box open while its text is emptied", async () => {
    actions();
    await userEvent.click(reply());

    await userEvent.type(box()!, "a");
    await userEvent.clear(box()!);

    expect(box()).toBeTruthy();
  });

  it("discards the text with Cancel", async () => {
    actions();
    await userEvent.click(reply());
    await userEvent.type(box()!, "Never mind");

    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(box()).toBeNull();
    expect(sessionStorage.length).toBe(0);
  });

  it("opens by itself on an unsent reply, without taking the focus", async () => {
    const first = actions();
    await userEvent.click(reply());
    await userEvent.type(box()!, "Half");
    first.unmount();

    actions();

    expect(box()!.value).toBe("Half");
    expect(document.activeElement).toBe(document.body);
  });

  it.each([
    ["it has just opened", false],
    ["it was restored from a draft", true],
  ])("puts the focus in the open box when %s", async (_, restored) => {
    if (restored) sessionStorage.setItem("comment-draft:outbox:7", "Half");
    actions();
    if (!restored) await userEvent.click(reply());
    (document.activeElement as HTMLElement).blur();

    await userEvent.click(reply());

    expect(document.activeElement).toBe(box());
  });

  it("returns the focus to Reply after Cancel", async () => {
    actions();
    await userEvent.click(reply());

    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(document.activeElement).toBe(reply());
  });
});

describe("editing a comment", () => {
  beforeEach(() => {
    sessionStorage.clear();
    mutation.mockReset();
    router.push.mockReset();
    router.refresh.mockReset();
  });

  const open = () => userEvent.click(button("Edit comment by Grace"));

  it("puts a box with the written Markdown in place of the text", async () => {
    actions(own);

    await open();

    expect(
      screen.getByRole<HTMLTextAreaElement>("textbox", {
        name: "Edit your comment",
      }),
    ).toBe(document.activeElement);
    expect(box()!.value).toBe("Old **text**");
    expect(screen.queryByText("Rendered text")).toBeNull();
    expect(screen.queryByText(/Commenting publicly/)).toBeNull();
  });

  it("saves the new text and shows the refreshed comment", async () => {
    mutation.mockResolvedValue(noContent());
    actions(own);
    await open();
    await userEvent.clear(box()!);
    await userEvent.type(box()!, "New text");

    await userEvent.click(button("Save"));

    expect(mutation).toHaveBeenCalledExactlyOnceWith("/api/comments/7", {
      method: "PUT",
      body: { body: "New text" },
    });
    expect(router.refresh).toHaveBeenCalledOnce();
    expect(box()).toBeNull();
    expect(screen.getByText("Rendered text")).toBeTruthy();
    expect(document.activeElement).toBe(button("Edit comment by Grace"));
    expect(sessionStorage.length).toBe(0);
  });

  it("leaves the focus where the reader has taken it while saving", async () => {
    mutation.mockResolvedValue(noContent());
    const { Page, arrive } = slowRefresh((text) => (
      <>
        <CommentActions
          slug="outbox"
          commentId={7}
          commenterName="Grace"
          name="Ada"
          canReply
          {...own}
        >
          <p>{text}</p>
        </CommentActions>
        <input aria-label="Elsewhere" />
      </>
    ));
    render(<Page />);
    await open();
    await userEvent.click(button("Save"));
    const elsewhere = screen.getByRole("textbox", { name: "Elsewhere" });
    await userEvent.click(elsewhere);

    await arrive("New text");

    expect(button("Edit comment by Grace")).toBeTruthy();
    expect(document.activeElement).toBe(elsewhere);
  });

  it("keeps the box until the new text has arrived", async () => {
    mutation.mockResolvedValue(noContent());
    const { Page, arrive } = slowRefresh((text) => (
      <CommentActions
        slug="outbox"
        commentId={7}
        commenterName="Grace"
        name="Ada"
        canReply
        {...own}
      >
        <p>{text}</p>
      </CommentActions>
    ));
    render(<Page />);
    await open();

    await userEvent.click(button("Save"));

    expect(button("Saving…").disabled).toBe(true);
    expect(screen.queryByText("Old text")).toBeNull();

    await arrive("New text");

    expect(screen.getByText("New text")).toBeTruthy();
    expect(box()).toBeNull();
  });

  it("goes back to the text as it was with Cancel", async () => {
    actions(own);
    await open();
    await userEvent.type(box()!, " and more");

    await userEvent.click(button("Cancel"));

    expect(screen.getByText("Rendered text")).toBeTruthy();
    expect(document.activeElement).toBe(button("Edit comment by Grace"));
    expect(sessionStorage.length).toBe(0);
    expect(mutation).not.toHaveBeenCalled();
  });

  it("opens again on an unsaved change, which a reply does not share", async () => {
    const first = actions(own);
    await open();
    await userEvent.type(box()!, "!");
    first.unmount();

    actions(own);

    expect(screen.getAllByRole("textbox")).toHaveLength(1);
    expect(box()!.value).toBe("Old **text**!");
  });

  it.each([
    [
      problem(429, { code: "rate_limited", retryAfterSeconds: 12 }),
      "This comment was edited a moment ago. You can save again in 12 seconds. Your text is kept.",
    ],
    [
      problem(429, { code: "rate_limited", retryAfterSeconds: 1 }),
      "This comment was edited a moment ago. You can save again in 1 second. Your text is kept.",
    ],
    [
      problem(404, { code: "comment_not_found" }),
      "This comment has been deleted. Your text is kept.",
    ],
    [
      problem(500),
      "Could not save your change. Your text is still here, please try again.",
    ],
  ])("keeps the text with a message (%#)", async (answer, message) => {
    mutation.mockResolvedValue(answer);
    actions(own);
    await open();

    await userEvent.click(button("Save"));

    expect((await screen.findByRole("alert")).textContent).toBe(message);
    expect(box()!.value).toBe("Old **text**");
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("sends a reader whose session has ended to sign-in and back", async () => {
    mutation.mockResolvedValue(problem(401));
    actions(own);
    await open();

    await userEvent.click(button("Save"));

    expect(router.push).toHaveBeenCalledWith(
      "/login?next=%2Fposts%2Foutbox%3Fthrough%3D7%23comment-7",
    );
  });
});

describe("deleting a comment", () => {
  beforeEach(() => {
    sessionStorage.clear();
    mutation.mockReset();
    router.push.mockReset();
    router.refresh.mockReset();
  });

  const ask = () => userEvent.click(button("Delete comment by Grace"));
  const confirm = () =>
    userEvent.click(within(dialog()!).getByRole("button", { name: "Delete" }));

  it.each([
    [own, "The text is removed for good."],
    [{ canDelete: true }, "The comment by Grace is removed for good."],
  ])("asks first (%#)", async (props, text) => {
    actions(props);

    await ask();

    expect(within(dialog()!).getByText("Delete this comment?")).toBeTruthy();
    expect(within(dialog()!).getByText(text)).toBeTruthy();
    await userEvent.click(button("Cancel"));
    expect(dialog()).toBeNull();
    expect(mutation).not.toHaveBeenCalled();
  });

  it("deletes once confirmed, and stays open until that is done", async () => {
    const answer = Promise.withResolvers<Response>();
    mutation.mockReturnValue(answer.promise);
    actions(own);

    await ask();
    await confirm();

    expect(mutation).toHaveBeenCalledExactlyOnceWith("/api/comments/7", {
      method: "DELETE",
    });
    expect(button("Deleting…").disabled).toBe(true);
    expect(button("Cancel").disabled).toBe(true);
    await userEvent.keyboard("{Escape}");
    expect(dialog()).toBeTruthy();

    await act(async () => answer.resolve(noContent()));

    expect(dialog()).toBeNull();
    expect(router.refresh).toHaveBeenCalledOnce();
  });

  it("is content when the comment is gone already", async () => {
    mutation.mockResolvedValue(problem(404, { code: "comment_not_found" }));
    actions(own);

    await ask();
    await confirm();

    expect(dialog()).toBeNull();
    expect(router.refresh).toHaveBeenCalledOnce();
  });

  it.each([
    ["the API refuses", () => Promise.resolve(problem(500))],
    ["the request fails", () => Promise.reject(new TypeError("down"))],
  ])("says so in the dialog when %s", async (_, answer) => {
    mutation.mockImplementation(answer);
    actions(own);

    await ask();
    await confirm();

    expect(within(dialog()!).getByRole("alert").textContent).toBe(
      "Could not delete the comment. Please try again.",
    );
    expect(router.refresh).not.toHaveBeenCalled();
    await userEvent.click(button("Cancel"));
    await ask();
    expect(within(dialog()!).queryByRole("alert")).toBeNull();
  });

  it("sends a reader whose session has ended to sign-in and back", async () => {
    mutation.mockResolvedValue(problem(401));
    actions(own);

    await ask();
    await confirm();

    expect(router.push).toHaveBeenCalledWith(
      "/login?next=%2Fposts%2Foutbox%3Fthrough%3D7%23comment-7",
    );
  });
});

describe("banning from a comment", () => {
  const ban = () => screen.getByRole("button", { name: "Ban Grace" });
  const confirm = () => screen.getByRole("button", { name: "Ban" });
  const wipe = () =>
    screen.getByRole("checkbox", {
      name: /^Also delete all comments and likes/,
    });
  const target = { ban: { userId: 41, banned: false } };

  beforeEach(() => {
    mutation.mockReset();
    router.push.mockReset();
    router.refresh.mockReset();
  });

  it("is not offered without a user to ban", () => {
    actions();

    expect(screen.queryByRole("button", { name: "Ban Grace" })).toBeNull();
  });

  it("asks first, and keeps the content unless told otherwise", async () => {
    mutation.mockResolvedValue(new Response(null, { status: 201 }));
    actions(target);

    await userEvent.click(ban());
    expect(screen.getByRole("alertdialog").textContent).toContain("Ban Grace?");
    expect(wipe().getAttribute("aria-checked")).toBe("false");
    expect(mutation).not.toHaveBeenCalled();
    await userEvent.click(confirm());

    expect(mutation).toHaveBeenCalledWith("/api/admin/bans", {
      method: "POST",
      body: { userId: 41, deleteContent: false },
    });
    expect(router.refresh).toHaveBeenCalledOnce();
    expect(dialog()).toBeNull();
  });

  it("deletes the content too when asked, and forgets that on cancel", async () => {
    mutation.mockResolvedValue(new Response(null, { status: 201 }));
    actions(target);

    await userEvent.click(ban());
    await userEvent.click(wipe());
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await userEvent.click(ban());
    expect(wipe().getAttribute("aria-checked")).toBe("false");
    await userEvent.click(wipe());
    await userEvent.click(confirm());

    expect(mutation).toHaveBeenCalledWith("/api/admin/bans", {
      method: "POST",
      body: { userId: 41, deleteContent: true },
    });
  });

  it("reads the page again when the user is gone", async () => {
    mutation.mockResolvedValue(problem(404, { code: "ban_target_not_found" }));
    actions(target);

    await userEvent.click(ban());
    await userEvent.click(confirm());

    expect(router.refresh).toHaveBeenCalledOnce();
    expect(dialog()).toBeNull();
  });

  it.each([
    ["the API refuses", () => Promise.resolve(problem(500))],
    ["the request fails", () => Promise.reject(new TypeError("down"))],
  ])("stays open with a message when %s", async (_, answer) => {
    mutation.mockImplementation(answer);
    actions(target);

    await userEvent.click(ban());
    await userEvent.click(confirm());

    expect(screen.getByRole("alert").textContent).toBe(
      "Could not ban the user. Please try again.",
    );
    expect(dialog()).not.toBeNull();
  });

  it("sends an admin whose session has ended to sign-in and back", async () => {
    mutation.mockResolvedValue(new Response(null, { status: 401 }));
    actions(target);

    await userEvent.click(ban());
    await userEvent.click(confirm());

    expect(router.push).toHaveBeenCalledWith(
      "/login?next=%2Fposts%2Foutbox%3Fthrough%3D7%23comment-7",
    );
  });

  it("only says so when the commenter is banned already", () => {
    actions({ ban: { userId: 41, banned: true } });

    expect(screen.queryByRole("button", { name: "Ban Grace" })).toBeNull();
    expect(screen.getByText("Banned")).toBeTruthy();
  });
});
