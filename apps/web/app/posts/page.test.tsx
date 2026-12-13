import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { fetchPostPage, notFound } = vi.hoisted(() => ({
  fetchPostPage: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

vi.mock("next/navigation", () => ({ notFound }));
vi.mock("@/lib/api/posts", () => ({ fetchPostPage }));

import PostsPage from "./page";

type PostList = (props: { searchParams: Promise<unknown> }) => Promise<unknown>;

function renderPostList(page: string) {
  const searchParams = Promise.resolve({ page });
  const section = PostsPage({ searchParams } as never) as ReactElement<{
    children: ReactElement<{
      children: ReactElement<{ searchParams: unknown }>;
    }>[];
  }>;
  const postList = section.props.children[1].props.children;
  return (postList.type as unknown as PostList)({
    searchParams: postList.props.searchParams as Promise<unknown>,
  });
}

describe("PostsPage page bound", () => {
  beforeEach(() => {
    fetchPostPage.mockReset();
    fetchPostPage.mockResolvedValue({ items: [], totalPages: 1 });
    notFound.mockClear();
  });

  it("requests the API for the maximum page number", async () => {
    fetchPostPage.mockResolvedValue({ items: [], totalPages: 100_001 });

    await renderPostList("100000");

    expect(fetchPostPage).toHaveBeenCalledWith(100_000);
  });

  it.each(["100001", "3000000000"])(
    "returns not found without calling the API for page %s",
    async (page) => {
      await expect(renderPostList(page)).rejects.toThrow("NEXT_NOT_FOUND");

      expect(fetchPostPage).not.toHaveBeenCalled();
    },
  );

  it("returns not found for a page past the last one", async () => {
    await expect(renderPostList("5")).rejects.toThrow("NEXT_NOT_FOUND");

    expect(fetchPostPage).toHaveBeenCalledWith(5);
  });
});
