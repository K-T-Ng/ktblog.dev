import { describe, expect, it } from "vitest";
import { renderArticle } from "./markdown";

// The first render loads Shiki grammars and themes, which is slow.
describe("renderArticle", { timeout: 20_000 }, () => {
  it("renders headings and paragraphs", async () => {
    const { html } = await renderArticle("# Title\n\nHello *world*");

    expect(html).toContain("Title</h1>");
    expect(html).toContain("<em>world</em>");
  });

  // components/article-body.tsx renders this string with dangerouslySetInnerHTML,
  // so raw HTML in the Markdown must never reach it unescaped.
  it.each([
    ["a script block", "<script>alert(1)</script>"],
    ["an inline event handler", 'text <img src=x onerror="alert(1)"> text'],
    ["an iframe", '<iframe src="https://evil.example"></iframe>'],
    ["raw HTML inside a list", "- <b onclick=alert(1)>x</b>"],
  ])("does not pass raw HTML through: %s", async (_name, markdown) => {
    const { html } = await renderArticle(markdown);

    expect(html).not.toMatch(/<(script|iframe|img|b)[\s>]/);
    expect(html).not.toContain("onerror=");
    expect(html).not.toContain("onclick=");
  });

  describe("heading anchors", () => {
    it("gives h2 and h3 a GitHub-style id and a trailing link", async () => {
      const { html } = await renderArticle("## Hello, World!\n\n### Sub part");

      expect(html).toContain('id="hello-world"');
      expect(html).toMatch(
        /<a [^>]*href="#hello-world"[^>]*aria-label="Link to section"[^>]*>#<\/a>/,
      );
      expect(html).toContain('id="sub-part"');
    });

    it("lists h2 and h3 in document order with depth", async () => {
      const { headings } = await renderArticle(
        "# Top\n\n## One\n\n### One A\n\n#### Deep\n\n## Two `code`",
      );

      expect(headings).toEqual([
        { id: "one", text: "One", depth: 2 },
        { id: "one-a", text: "One A", depth: 3 },
        { id: "two-code", text: "Two code", depth: 2 },
      ]);
    });

    it("keeps ids of repeated headings unique and matching the list", async () => {
      const { html, headings } = await renderArticle("## Same\n\n## Same");

      expect(headings.map((h) => h.id)).toEqual(["same", "same-1"]);
      for (const { id } of headings) {
        expect(html).toContain(`id="${id}"`);
      }
    });

    it("does not include the anchor mark in the heading text", async () => {
      const { headings } = await renderArticle("## Plain");

      expect(headings[0].text).toBe("Plain");
    });
  });

  describe("code windows", () => {
    it("wraps a code block in a frame with language label and copy button", async () => {
      const { html } = await renderArticle(
        "```kotlin\nval x = 1\nval y = 2\n```",
      );

      expect(html).toContain('<figure class="code-window">');
      expect(html).toContain('data-slot="code-window-lang"');
      expect(html).toMatch(/data-slot="code-window-lang"[^>]*>kotlin</);
      expect(html).toContain("data-copy");
      expect(html).toContain("val");
    });

    it("labels blocks without a language as text", async () => {
      const { html } = await renderArticle("```\nline one\nline two\n```");

      expect(html).toMatch(/data-slot="code-window-lang"[^>]*>text</);
    });

    it("does not fail on an unknown code language", async () => {
      const { html } = await renderArticle("```nonsense\nfoo\n```");

      expect(html).toContain("foo");
    });

    it("numbers lines of multi-line code in a known language", async () => {
      const { html } = await renderArticle(
        "```kotlin\nval x = 1\nval y = 2\n```",
      );

      expect(html).toContain('data-line-numbers="true"');
    });

    it("omits line numbers for text, unlabeled and single-line blocks", async () => {
      const text = await renderArticle("```text\na\nb\n```");
      const none = await renderArticle("```\na\nb\n```");
      const single = await renderArticle("```kotlin\nval x = 1\n```");

      for (const { html } of [text, none, single]) {
        expect(html).toContain('data-line-numbers="false"');
        expect(html).not.toContain('data-line-numbers="true"');
      }
    });

    it("uses CSS variables for token colours", async () => {
      const { html } = await renderArticle("```kotlin\nval x = 1\n```");

      expect(html).toContain("var(--shiki-");
    });
  });

  describe("reading time", () => {
    const words = (n: number) =>
      Array.from({ length: n }, () => "word").join(" ");

    it("is at least one minute", async () => {
      expect((await renderArticle("hi")).readingMinutes).toBe(1);
      expect((await renderArticle("")).readingMinutes).toBe(1);
    });

    it("rounds up at 200 words per minute", async () => {
      expect((await renderArticle(words(200))).readingMinutes).toBe(1);
      expect((await renderArticle(words(201))).readingMinutes).toBe(2);
      expect((await renderArticle(words(450))).readingMinutes).toBe(3);
    });
  });
});
