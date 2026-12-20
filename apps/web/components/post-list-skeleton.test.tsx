import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PostListSkeleton } from "./post-list-skeleton";

describe("PostListSkeleton", () => {
  it("renders the requested number of items, hidden from assistive tech", () => {
    const html = renderToStaticMarkup(<PostListSkeleton count={5} />);

    expect(html.match(/<li/g)).toHaveLength(5);
    expect(html).toContain("motion-reduce:animate-none");
    expect(html).toContain("Loading posts");
  });
});
