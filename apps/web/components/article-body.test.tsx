import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ArticleBody } from "./article-body";

describe("ArticleBody", () => {
  it("renders the article html inside the prose container", () => {
    const html = renderToStaticMarkup(<ArticleBody html="<p>Hello</p>" />);

    expect(html).toContain("<p>Hello</p>");
    expect(html).toContain("prose");
  });
});
