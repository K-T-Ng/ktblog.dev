import { describe, expect, it } from "vitest";
import { renderComment } from "./comment-markdown";

const REL = 'rel="nofollow ugc noopener"';

// One block per row of the table in §3.4 of the reader interaction spec.
describe("renderComment", () => {
  it("renders bold, italic, lists, quotes and inline code", async () => {
    const html = await renderComment(
      "**bold** *italic* `code`\n\n- one\n\n1. two\n\n> quoted",
    );

    expect(html).toContain("<strong>bold</strong>");
    expect(html).toContain("<em>italic</em>");
    expect(html).toContain("<code>code</code>");
    expect(html).toMatch(/<ul>\s*<li>one<\/li>/);
    expect(html).toMatch(/<ol>\s*<li>two<\/li>/);
    expect(html).toMatch(/<blockquote>\s*<p>quoted<\/p>/);
  });

  it("highlights fenced code without window bar and copy button", async () => {
    const html = await renderComment("```kotlin\nval a = 1\nval b = 2\n```");

    expect(html).toContain("--shiki-token-keyword");
    expect(html).not.toContain("window-bar");
    expect(html).not.toContain("<button");
  });

  it("links written links and bare addresses with rel", async () => {
    const html = await renderComment(
      "[docs](https://a.example/x) and http://b.example and <https://c.example>\n\n[ref][r]\n\n[r]: https://d.example",
    );

    for (const href of [
      "https://a.example/x",
      "http://b.example",
      "https://c.example",
      "https://d.example",
    ]) {
      expect(html).toContain(`<a href="${href}" ${REL}>`);
    }
  });

  it.each([
    "[text](javascript:alert(1))",
    "[text](JAVASCRIPT:alert(1))",
    "[text](/relative)",
    "[text](#anchor)",
    "[text](//host.example)",
    "[text](https:relative)",
    "[text](mailto:a@b.example)",
    "[text](data:text/html,x)",
    "[text][r]\n\n[r]: ftp://a.example",
  ])("keeps only the text of the link %j", async (markdown) => {
    expect(await renderComment(markdown)).toBe("<p>text</p>");
  });

  it.each([
    ["http://www.a.example", "http://www.a.example"],
    ["<http://www.a.example>", "http://www.a.example"],
    ["[x]: http://www.a.example", "http://www.a.example"],
    ["[www.a.example](http://www.a.example)", "www.a.example"],
    ["[w](http://www.a.example)", "w"],
  ])("links the www address in %j", async (typed, label) => {
    expect(await renderComment(typed)).toContain(
      `<a href="http://www.a.example" ${REL}>${label}</a>`,
    );
  });

  it.each(["www.a.example", "someone@a.example", "[x]: www.a.example"])(
    "does not link %j, which is no http address",
    async (text) => {
      expect(await renderComment(text)).toBe(`<p>${text}</p>`);
    },
  );

  it("turns headings into normal paragraphs", async () => {
    expect(await renderComment("# One\n\nTwo\n---")).toBe(
      "<p>One</p>\n<p>Two</p>",
    );
  });

  it.each([
    ["![a cat](https://a.example/cat.png)", "<p>a cat</p>"],
    ["![a cat][c]\n\n[c]: https://a.example/cat.png", "<p>a cat</p>"],
    [
      "[![logo](https://a.example/l.png)](https://a.example)",
      `<p><a href="https://a.example" ${REL}>logo</a></p>`,
    ],
  ])(
    "shows the alternative text of the image in %j",
    async (markdown, html) => {
      expect(await renderComment(markdown)).toBe(html);
    },
  );

  it.each([
    ["HTML block", "<div>hi</div>", "<p>&#x3C;div>hi&#x3C;/div></p>"],
    ["inline HTML", "a <b>b</b>", "<p>a &#x3C;b>b&#x3C;/b></p>"],
    ["table", "| a |\n| - |\n| 1 |", "<p>| a |<br>\n| - |<br>\n| 1 |</p>"],
    ["footnote", "a[^1]\n\n[^1]: note", "<p>a[^1]</p>\n<p>[^1]: note</p>"],
    ["task list", "- [ ] do", "<ul>\n<li>[ ] do</li>\n</ul>"],
    ["strikethrough", "~~no~~", "<p>~~no~~</p>"],
  ])("shows %s as typed", async (_, markdown, html) => {
    expect(await renderComment(markdown)).toBe(html);
  });

  it("shows a mermaid block as code", async () => {
    const html = await renderComment("```mermaid\ngraph TD; A-->B\n```");

    expect(html).toContain("<pre");
    expect(html).toContain("graph");
    expect(html).not.toContain("<svg");
  });

  it("keeps a single line break", async () => {
    expect(await renderComment("one\ntwo")).toBe("<p>one<br>\ntwo</p>");
  });

  it.each([
    ["[Note]: fixed", "<p>[Note]: fixed</p>"],
    [
      "I tried it.\n\n[Update]: works",
      "<p>I tried it.</p>\n<p>[Update]: works</p>",
    ],
    [
      "[Spec]: https://a.example",
      `<p>[Spec]: <a href="https://a.example" ${REL}>https://a.example</a></p>`,
    ],
    [
      "[a][r]\n\n[r]: https://a.example\n[r]: second",
      `<p><a href="https://a.example" ${REL}>a</a></p>\n<p>[r]: second</p>`,
    ],
  ])("keeps the text of a definition nothing uses: %j", async (typed, html) => {
    expect(await renderComment(typed)).toBe(html);
  });

  // Each of these kept Shiki busy for seconds, during which no request is served.
  it.each([
    ["markdown", "a<".repeat(985)],
    ["vue", "a<".repeat(981)],
    ["csharp", `${"<a ".repeat(33)}\n`.repeat(19)],
    ["cpp", `${"+[".repeat(50)}\n`.repeat(19)],
  ])("does not highlight %s", async (language, code) => {
    const html = await renderComment(`\`\`\`${language}\n${code}\n\`\`\``);

    expect(html).toContain("<pre");
    expect(html).not.toContain("--shiki-token");
  });

  it("renders a comment once, however often it is read", async () => {
    const slow = `\`\`\`ruby\n${`${"<!--".repeat(25)}\n`.repeat(19)}\`\`\``;
    const first = await renderComment(slow);

    const start = performance.now();
    await expect(renderComment(slow)).resolves.toBe(first);
    expect(performance.now() - start).toBeLessThan(20);
  });

  it("does not highlight a very long line", async () => {
    const line = `val a = "${"x".repeat(600)}"`;

    const html = await renderComment(`\`\`\`kotlin\n${line}\n\`\`\``);

    expect(html).toContain("x".repeat(600));
    expect(html).not.toContain("--shiki-token-keyword");
  });

  it.each(["ts", "js", "sh", "kt", "py", "yml", "dockerfile"])(
    "highlights code marked as %s",
    async (language) => {
      const html = await renderComment(`\`\`\`${language}\n"a" # 1\n\`\`\``);

      expect(html).toContain("--shiki-");
      expect(html).toContain("<span");
    },
  );

  it.each([
    ["deep quotes", ">".repeat(2000)],
    ["deep quotes around a word", `${">".repeat(1700)}a`],
    ["deep lists", `${"- ".repeat(999)}a`],
  ])("shows %s as typed", async (_, typed) => {
    expect(await renderComment(typed)).toBe(`<p>${typed}</p>`);
  });
});
