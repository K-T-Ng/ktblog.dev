import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const read = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/engagement", () => ({ fetchEngagement: read }));

import { PostEngagement } from "./post-engagement";

async function show() {
  const box = document.createElement("div");
  box.innerHTML = renderToStaticMarkup(await PostEngagement({ slug: "a" }));
  return box;
}

const engagement = (likeCount: number, commentCount: number) => ({
  likeCount,
  commentCount,
  liked: false,
  commenting: "allowed",
});

describe("PostEngagement", () => {
  beforeEach(() => read.mockReset());

  it("shows both counts and links the comments", async () => {
    read.mockResolvedValue(engagement(12, 3));

    const box = await show();

    expect(box.textContent).toBe(" · 12 likes · 3 comments");
    expect(box.querySelector("a")?.getAttribute("href")).toBe("#comments");
    expect(read).toHaveBeenCalledWith("a");
  });

  it("counts a single like and comment in the singular", async () => {
    read.mockResolvedValue(engagement(1, 1));

    expect((await show()).textContent).toBe(" · 1 like · 1 comment");
  });

  it("shows nothing when the counts cannot be read", async () => {
    read.mockResolvedValue(null);

    expect((await show()).innerHTML).toBe("");
  });
});
