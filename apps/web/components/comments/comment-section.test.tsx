import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const threadsRead = vi.hoisted(() => vi.fn());
const engagementRead = vi.hoisted(() => vi.fn());
const userRead = vi.hoisted(() => vi.fn());
// Tested on its own in Node: Shiki cannot load its engine under jsdom.
vi.mock("@/lib/comment-markdown", () => ({
  renderComment: async (body: string) => `<p>rendered ${body}</p>`,
}));
vi.mock("@/lib/api/comments", () => ({ fetchCommentThreads: threadsRead }));
vi.mock("@/lib/api/engagement", () => ({ fetchEngagement: engagementRead }));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: userRead }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

import { CommentCount, CommentThreads } from "./comment-section";

const comment = (id: number, overrides: object = {}) => ({
  id,
  body: `comment ${id}`,
  commenter: { displayName: "Ada Lovelace", avatarUrl: null, admin: false },
  createdAt: "2026-12-31T23:00:00Z",
  editedAt: null,
  mine: false,
  ...overrides,
});

const threads = async (searchParams: Record<string, string | string[]> = {}) =>
  render(
    await CommentThreads({
      slug: "a",
      searchParams: Promise.resolve(searchParams),
    }),
  );

const item = (id: number) => document.getElementById(`comment-${id}`)!;

describe("CommentThreads", () => {
  beforeEach(() => {
    sessionStorage.clear();
    threadsRead.mockReset();
    engagementRead.mockResolvedValue({ commenting: "allowed" });
    userRead.mockResolvedValue({ displayName: "Linus" });
  });

  const oneThread = {
    threads: [
      {
        comment: comment(1, { body: null, commenter: null }),
        replies: [comment(2)],
      },
    ],
    nextThrough: null,
  };

  it("shows threads and replies in the order of the API", async () => {
    threadsRead.mockResolvedValue({
      threads: [
        { comment: comment(1), replies: [comment(3), comment(4)] },
        { comment: comment(2), replies: [] },
      ],
      nextThrough: null,
    });

    await threads();

    expect(
      [...document.querySelectorAll('[id^="comment-"]')].map((e) => e.id),
    ).toEqual(["comment-1", "comment-3", "comment-4", "comment-2"]);
    expect(threadsRead).toHaveBeenCalledWith("a", null);
  });

  it("shows name, date, Markdown body and a link to the comment", async () => {
    threadsRead.mockResolvedValue({
      threads: [{ comment: comment(1, { body: "hello" }), replies: [] }],
      nextThrough: null,
    });

    await threads();

    const first = within(item(1));
    expect(first.getByText("Ada Lovelace")).toBeTruthy();
    expect(first.getByText("AL")).toBeTruthy();
    expect(first.getByText("rendered hello").tagName).toBe("P");
    expect(
      first.getByRole("link", { name: "2026-12-31" }).getAttribute("href"),
    ).toBe("/posts/a?through=1#comment-1");
    expect(first.queryByText("edited")).toBeNull();
    expect(first.queryByText("Author")).toBeNull();
    expect(first.queryByText(/replying to/)).toBeNull();
  });

  it("marks edited comments, the Author and who a reply answers", async () => {
    threadsRead.mockResolvedValue({
      threads: [
        {
          comment: comment(1),
          replies: [
            comment(2, {
              editedAt: "2027-01-01T00:00:00Z",
              replyingTo: "Grace",
              commenter: { displayName: "K", admin: true },
            }),
          ],
        },
      ],
      nextThrough: null,
    });

    await threads();

    const reply = within(item(2));
    expect(reply.getByText("edited")).toBeTruthy();
    expect(reply.getByText("Author")).toBeTruthy();
    expect(reply.getByText("replying to Grace")).toBeTruthy();
  });

  it("shows a deleted comment without name and avatar", async () => {
    threadsRead.mockResolvedValue({
      threads: [
        {
          comment: comment(1, { body: null, commenter: null }),
          replies: [comment(2)],
        },
      ],
      nextThrough: null,
    });

    await threads();

    expect(item(1).textContent).toBe("Comment deleted");
  });

  it("offers Load more when there are further threads", async () => {
    threadsRead.mockResolvedValue({
      threads: [{ comment: comment(1), replies: [] }],
      nextThrough: 184,
    });

    await threads();

    expect(
      screen.getByRole("link", { name: "Load more" }).getAttribute("href"),
    ).toBe("/posts/a?through=184");
  });

  it("says when there are no comments yet", async () => {
    threadsRead.mockResolvedValue({ threads: [], nextThrough: null });

    await threads();

    expect(screen.getByText("No comments yet. Be the first.")).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByRole("textbox", { name: "Your comment" })).toBeTruthy();
  });

  it("offers a user a reply to each comment that is not deleted, and a new comment", async () => {
    threadsRead.mockResolvedValue(oneThread);

    await threads();

    expect(
      within(item(2)).getByRole("button", { name: "Reply to Ada Lovelace" }),
    ).toBeTruthy();
    expect(within(item(1)).queryByRole("button")).toBeNull();
    expect(screen.getByRole("textbox", { name: "Your comment" })).toBeTruthy();
    expect(screen.getByText("Linus")).toBeTruthy();
  });

  const own = {
    threads: [{ comment: comment(1, { mine: true }), replies: [comment(2)] }],
    nextThrough: null,
  };

  const actionsOf = (id: number) =>
    within(item(id))
      .queryAllByRole("button")
      .map((button) => button.textContent);

  it.each([
    ["a user", "allowed", false, ["Reply", "Edit", "Delete"], ["Reply"]],
    [
      "the admin",
      "allowed",
      true,
      ["Reply", "Edit", "Delete"],
      ["Reply", "Delete"],
    ],
    ["a banned user", "banned", false, ["Delete"], []],
    ["a user during a pause", "paused", false, ["Delete"], []],
  ])(
    "offers %s on their own and on another comment what they may do",
    async (_, commenting, admin, onOwn, onOther) => {
      engagementRead.mockResolvedValue({ commenting });
      userRead.mockResolvedValue({ displayName: "Linus", admin });
      threadsRead.mockResolvedValue(own);

      await threads();

      expect(actionsOf(1)).toEqual(onOwn);
      expect(actionsOf(2)).toEqual(onOther);
    },
  );

  it("tells a banned reader that they cannot comment", async () => {
    engagementRead.mockResolvedValue({ commenting: "banned" });
    threadsRead.mockResolvedValue(own);

    await threads();

    expect(screen.getByRole("status").textContent).toBe(
      "You can't comment on this site.",
    );
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("offers the admin a ban of each commenter but the admin", async () => {
    userRead.mockResolvedValue({ displayName: "Linus", admin: true });
    const by = (admin: boolean, banned: boolean, userId: number) => ({
      commenter: { displayName: "Ada", avatarUrl: null, admin, userId, banned },
    });
    threadsRead.mockResolvedValue({
      threads: [
        {
          comment: comment(1, by(false, false, 41)),
          replies: [
            comment(2, by(true, false, 1)),
            comment(3, by(false, true, 42)),
          ],
        },
      ],
      nextThrough: null,
    });

    await threads();

    expect(actionsOf(1)).toContain("Ban");
    expect(actionsOf(2)).not.toContain("Ban");
    expect(actionsOf(3)).not.toContain("Ban");
    expect(within(item(3)).getByText("Banned")).toBeTruthy();
  });

  it("still lets a commenter delete when the API cannot say who may write", async () => {
    engagementRead.mockResolvedValue(null);
    threadsRead.mockResolvedValue(own);

    await threads();

    expect(actionsOf(1)).toEqual(["Delete"]);
  });

  it.each([
    [{}, "/login?next=%2Fposts%2Fa%23comments"],
    [{ through: "25" }, "/login?next=%2Fposts%2Fa%3Fthrough%3D25%23comments"],
    [{ through: "nonsense" }, "/login?next=%2Fposts%2Fa%23comments"],
  ])(
    "asks a signed-out reader to sign in, and back to the comments shown (%j)",
    async (searchParams, signIn) => {
      engagementRead.mockResolvedValue({ commenting: "sign_in_required" });
      threadsRead.mockResolvedValue(oneThread);

      await threads(searchParams);

      expect(
        screen
          .getByRole("link", { name: "Sign in to comment" })
          .getAttribute("href"),
      ).toBe(signIn);
      expect(screen.queryByRole("textbox")).toBeNull();
      expect(screen.queryByRole("button", { name: /^Reply/ })).toBeNull();
    },
  );

  it("says that comments are paused in place of the box", async () => {
    engagementRead.mockResolvedValue({ commenting: "paused" });
    threadsRead.mockResolvedValue(oneThread);

    await threads();

    expect(screen.getByText("Comments are paused.")).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("offers no writing when the API cannot say who may", async () => {
    engagementRead.mockResolvedValue(null);
    threadsRead.mockResolvedValue(oneThread);

    await threads();

    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(
      screen.queryByRole("link", { name: "Sign in to comment" }),
    ).toBeNull();
  });

  it("offers Try again when the comments cannot be loaded", async () => {
    threadsRead.mockResolvedValue(null);

    await threads();

    expect(screen.getByRole("alert").textContent).toContain(
      "Comments could not be loaded.",
    );
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });

  it.each([
    [{ through: "25" }, 25],
    [{ through: "nonsense" }, null],
    [{ through: ["1", "2"] }, null],
  ])("reads the window of %j", async (searchParams, through) => {
    threadsRead.mockResolvedValue({ threads: [], nextThrough: null });

    await threads(searchParams);

    expect(threadsRead).toHaveBeenCalledWith("a", through);
  });
});

describe("CommentCount", () => {
  it("is the number the API counts", async () => {
    engagementRead.mockResolvedValue({ commentCount: 3 });

    const { container } = render(await CommentCount({ slug: "a" }));

    expect(container.textContent).toBe("3");
  });

  it("is left out when the API cannot say", async () => {
    engagementRead.mockResolvedValue(null);

    expect(await CommentCount({ slug: "a" })).toBeNull();
  });
});
