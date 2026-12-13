import { describe, expect, it } from "vitest";
import { renderMarkdown } from "./markdown";

// The first render loads Shiki grammars and themes, which is slow.
describe("renderMarkdown", { timeout: 20_000 }, () => {
  it("renders headings and paragraphs", async () => {
    const html = await renderMarkdown("# Title\n\nHello *world*");

    expect(html).toContain("<h1>Title</h1>");
    expect(html).toContain("<em>world</em>");
  });

  it("highlights fenced code blocks", async () => {
    const html = await renderMarkdown("```kotlin\nval x = 1\n```");

    expect(html).toContain('class="shiki');
    expect(html).toContain("val");
  });

  it("does not fail on an unknown code language", async () => {
    const html = await renderMarkdown("```nonsense\nfoo\n```");

    expect(html).toContain("foo");
  });

  it("does not pass raw HTML through", async () => {
    const html = await renderMarkdown("<script>alert(1)</script>");

    expect(html).not.toContain("<script>");
  });
});
