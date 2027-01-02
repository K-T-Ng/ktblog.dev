import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AdminComment } from "@/lib/api/admin";

const read = vi.hoisted(() => vi.fn());
const mutation = vi.hoisted(() => vi.fn());
const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
const navigation = vi.hoisted(() => ({
  redirect: vi.fn((path: string) => {
    throw new Error(`redirect ${path}`);
  }),
}));
vi.mock("@/lib/api/admin", () => ({ fetchAdminCommentPage: read }));
vi.mock("@/lib/api/mutation", () => ({ apiMutation: mutation }));
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  redirect: navigation.redirect,
}));

import { CommentList } from "./comment-list";

const comment = (
  id: number,
  {
    commenter,
    post,
    ...rest
  }: Partial<Omit<AdminComment, "commenter" | "post">> & {
    commenter?: Partial<AdminComment["commenter"]>;
    post?: Partial<AdminComment["post"]>;
  } = {},
): AdminComment => ({
  id,
  body: `Text **${id}**`,
  createdAt: "2026-12-29T10:00:00Z",
  editedAt: null,
  post: { slug: "outbox", title: "An outbox", visible: true, ...post },
  commenter: {
    userId: id,
    displayName: "Grace",
    avatarUrl: null,
    provider: "github",
    admin: false,
    banned: false,
    ...commenter,
  },
  ...rest,
});

async function list(items: AdminComment[], page = 0, totalPages = 1) {
  read.mockResolvedValue({
    items,
    page,
    size: 10,
    totalItems: items.length,
    totalPages,
  });
  return render(await CommentList({ page, userId: 100 }));
}

const rows = () => screen.getAllByRole("row").slice(1);

describe("CommentList", () => {
  beforeEach(() => {
    mutation.mockReset();
    router.push.mockReset();
    router.refresh.mockReset();
  });

  it("shows each comment as typed, with its commenter, date and post", async () => {
    await list([
      comment(2, {
        editedAt: "2026-12-30T10:00:00Z",
        commenter: { provider: "google", banned: true },
      }),
      comment(1, { commenter: { displayName: "Ada", admin: true } }),
    ]);

    const [banned, admin] = rows();
    expect(banned.textContent).toContain("Text **2**");
    expect(banned.textContent).toContain("Grace");
    expect(banned.textContent).toContain("via Google");
    expect(banned.textContent).toContain("Banned");
    expect(banned.textContent).toContain("2026-12-29");
    expect(banned.textContent).toContain("edited");
    expect(
      within(banned)
        .getByRole("link", { name: "An outbox" })
        .getAttribute("href"),
    ).toBe("/posts/outbox?through=2#comment-2");
    expect(admin.textContent).toContain("via GitHub");
    expect(admin.textContent).toContain("Author");
    expect(admin.textContent).not.toContain("Banned");
    expect(admin.textContent).not.toContain("edited");
  });

  it("offers no link and no deletion for a comment on a hidden post", async () => {
    await list([comment(1, { post: { visible: false } })]);

    const [row] = rows();
    expect(row.textContent).toContain("on An outbox");
    expect(row.textContent).toContain("Post hidden");
    expect(within(row).queryByRole("link")).toBeNull();
    expect(within(row).queryByRole("button", { name: /^Delete/ })).toBeNull();
  });

  it("deletes a comment after asking, and reads the page again", async () => {
    mutation.mockResolvedValue(new Response(null, { status: 204 }));
    await list([comment(7)]);

    await userEvent.click(
      screen.getByRole("button", { name: "Delete comment by Grace" }),
    );
    expect(screen.getByRole("alertdialog").textContent).toContain(
      "The comment by Grace is removed for good.",
    );
    expect(mutation).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));

    expect(mutation).toHaveBeenCalledWith("/api/comments/7", {
      method: "DELETE",
    });
    expect(router.refresh).toHaveBeenCalledOnce();
  });

  it.each([
    ["their own", 100, "The text is removed for good."],
    ["another admin's", 101, "The comment by Ada is removed for good."],
  ])(
    "asks an admin about %s comment accordingly",
    async (_, userId, question) => {
      await list([
        comment(7, {
          commenter: { userId, displayName: "Ada", admin: true },
        }),
      ]);

      await userEvent.click(
        screen.getByRole("button", { name: "Delete comment by Ada" }),
      );

      expect(screen.getByRole("alertdialog").textContent).toContain(question);
    },
  );

  it("comes back to the same page after signing in again", async () => {
    mutation.mockResolvedValue(new Response("", { status: 401 }));
    await list([comment(7)], 2, 3);

    await userEvent.click(
      screen.getByRole("button", { name: "Delete comment by Grace" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));

    expect(router.push).toHaveBeenCalledWith(
      "/login?next=%2Fadmin%2Fcomments%3Fpage%3D2",
    );
  });

  it("offers a ban of a commenter who can still be banned", async () => {
    mutation.mockResolvedValue(new Response(null, { status: 201 }));
    await list([
      comment(3, { post: { visible: false } }),
      comment(2, { commenter: { displayName: "Bob", banned: true } }),
      comment(1, { commenter: { displayName: "Ada", admin: true } }),
    ]);

    expect(screen.queryByRole("button", { name: "Ban Bob" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Ban Ada" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Ban Grace" }));
    await userEvent.click(screen.getByRole("button", { name: "Ban" }));

    expect(mutation).toHaveBeenCalledWith("/api/admin/bans", {
      method: "POST",
      body: { userId: 3, deleteContent: false },
    });
  });

  it("says when there are none", async () => {
    await list([], 0, 0);

    expect(screen.getByText("No comments yet.")).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it.each([
    [1, 1, "/admin/comments"],
    [3, 2, "/admin/comments?page=1"],
    [1, 0, "/admin/comments"],
  ])(
    "goes from page %i of %i to the last one there is",
    async (page, totalPages, path) => {
      await expect(list([], page, totalPages)).rejects.toThrow(
        `redirect ${path}`,
      );
    },
  );

  it("pages through the comments", async () => {
    await list([comment(1)], 0, 2);

    expect(
      screen.getByRole("link", { name: "Older →" }).getAttribute("href"),
    ).toBe("/admin/comments?page=1");
  });
});
