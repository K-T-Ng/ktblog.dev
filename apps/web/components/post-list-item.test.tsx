import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PostListItem } from "./post-list-item";

const post = {
  slug: "hello",
  title: "Hello",
  summary: "A summary",
  publishedAt: "2026-01-02T00:00:00Z",
};

describe("PostListItem", () => {
  it("links the title to the post under an h2 by default", () => {
    const html = renderToStaticMarkup(<PostListItem post={post} />);

    expect(html).toMatch(/<h2[^>]*><a[^>]*href="\/posts\/hello"[^>]*>Hello/);
    expect(html).toContain("A summary");
    expect(html).toContain("2026-01-02");
  });

  it("uses the requested heading level", () => {
    const html = renderToStaticMarkup(
      <PostListItem post={post} headingLevel={3} />,
    );

    expect(html).toContain("<h3");
    expect(html).not.toContain("<h2");
  });
});
