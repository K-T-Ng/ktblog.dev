import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ArticleSkeleton } from "./article-skeleton";

describe("ArticleSkeleton", () => {
  it("announces loading to screen readers", () => {
    const html = renderToStaticMarkup(<ArticleSkeleton />);

    expect(html).toContain('role="status"');
    expect(html).toContain("Loading post");
  });
});
