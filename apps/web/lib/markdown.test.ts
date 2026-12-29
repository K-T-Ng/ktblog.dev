import { describe, expect, it } from "vitest";
import { renderArticle } from "./markdown";

describe("renderArticle", () => {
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

describe("renderArticle: GitHub Flavored Markdown", () => {
  it("renders a table inside its own keyboard-scrollable box", async () => {
    const { html } = await renderArticle("| a | b |\n| - | - |\n| 1 | 2 |");

    expect(html).toMatch(
      /<div class="table-scroll" role="group" aria-label="Table" tabindex="0">\s*<table>/,
    );
    expect(html).toContain("<th>a</th>");
    expect(html).toContain("<td>2</td>");
  });

  it("renders strikethrough", async () => {
    const { html } = await renderArticle("~~gone~~");

    expect(html).toContain("<del>gone</del>");
  });

  it("keeps single tildes as written", async () => {
    const { html } = await renderArticle("5~10 minutes, 20~30 minutes");

    expect(html).toBe("<p>5~10 minutes, 20~30 minutes</p>");
  });

  it("turns bare URLs and email addresses into links", async () => {
    const { html } = await renderArticle(
      "See https://example.com/a or mail me@example.com",
    );

    expect(html).toContain('<a href="https://example.com/a">');
    expect(html).toContain('<a href="mailto:me@example.com">');
  });

  it("renders task lists as disabled checkboxes that state their status", async () => {
    const { html } = await renderArticle("- [x] shipped\n- [ ] pending");

    expect(html).toContain(
      '<input type="checkbox" checked disabled aria-label="Done"> shipped',
    );
    expect(html).toContain(
      '<input type="checkbox" disabled aria-label="Not done"> pending',
    );
  });

  describe("footnotes", () => {
    const markdown = "## Section\n\nClaim.[^1]\n\n[^1]: Source.";

    it("links the reference and the note both ways under a hidden heading", async () => {
      const { html } = await renderArticle(markdown);

      expect(html).toContain('href="#user-content-fn-1"');
      expect(html).toContain('href="#user-content-fnref-1"');
      expect(html).toMatch(/<h2 [^>]*class="sr-only"[^>]*>Footnotes<\/h2>/);
    });

    it("leaves the footnotes heading out of the table of contents", async () => {
      const { html, headings } = await renderArticle(markdown);

      expect(headings).toEqual([{ id: "section", text: "Section", depth: 2 }]);
      expect(html).not.toContain('href="#footnote-label"');
    });
  });

  it.each([
    ["a table cell", "| a |\n| - |\n| <img src=x onerror=alert(1)> |"],
    ["a footnote", "x[^1]\n\n[^1]: <script>alert(1)</script>"],
    ["strikethrough", "~~<iframe></iframe>~~"],
  ])("still drops raw HTML in %s", async (_name, source) => {
    const { html } = await renderArticle(source);

    expect(html).not.toMatch(/<(script|iframe|img)[\s>]/);
    expect(html).not.toContain("onerror=");
  });
});

describe("renderArticle: diagrams", () => {
  const fence = (source: string) => "```mermaid\n" + source + "\n```";

  it("draws a mermaid block as SVG instead of showing its source", async () => {
    const { html, diagramErrors } = await renderArticle(
      fence("flowchart LR\n  Editor --> Lock"),
    );

    expect(html).toMatch(
      /<div class="diagram" role="group" aria-label="Diagram" tabindex="0"><svg /,
    );
    expect(html).toContain(">Editor</text>");
    expect(html).not.toContain("flowchart LR");
    expect(html).not.toContain("code-window");
    expect(diagramErrors).toEqual([]);
  });

  it("keeps a diagram at 80% of its natural width or more", async () => {
    const { html } = await renderArticle(fence("flowchart LR\n  A --> B"));

    const natural = Number(/max-width:(\d+(?:\.\d+)?)px/.exec(html)?.[1]);
    const smallest = Number(/min-width:(\d+(?:\.\d+)?)px/.exec(html)?.[1]);
    expect(natural).toBeGreaterThan(0);
    expect(smallest).toBeCloseTo(natural * 0.8);
  });

  it("gives each diagram of an article its own id", async () => {
    const block = fence("flowchart LR\n  A --> B");
    const { html } = await renderArticle(
      `${block}\n\n- item\n\n  ${block.replaceAll("\n", "\n  ")}`,
    );

    const ids = [...html.matchAll(/<svg [^>]*?\sid="([^"]+)"/g)].map(
      (m) => m[1],
    );
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
  });

  it("does not count diagram source towards reading time", async () => {
    const prose = Array.from({ length: 200 }, () => "word").join(" ");
    const diagram = fence("flowchart LR\n  A --> B");
    const broken = fence("flowchart LR\n  A -->");

    const { readingMinutes } = await renderArticle(
      `${prose}\n\n${diagram}\n\n${broken}`,
    );

    expect(readingMinutes).toBe(1);
  });

  describe("for screen readers", () => {
    it("lets the labels be read when the author gives no title", async () => {
      const { html } = await renderArticle(fence("flowchart LR\n  A --> B"));

      expect(html).not.toContain('role="img"');
      expect(html).not.toContain("aria-roledescription");
    });

    it("presents a titled diagram as an image with that name", async () => {
      const { html } = await renderArticle(
        fence("flowchart LR\n  accTitle: Lock flow\n  A --> B"),
      );

      const [, titleId] = /<svg [^>]*aria-labelledby="([^"]+)"/.exec(html)!;
      expect(html).toContain('role="img"');
      expect(html).toContain(`<title id="${titleId}">Lock flow</title>`);
    });
  });

  // globals.css colours these by series class, so none may be left without one.
  describe("chart series", () => {
    const colours = (html: string, name: string) =>
      [
        ...html.matchAll(new RegExp(`class="${name}-\\d+ (series-\\d)"`, "g")),
      ].map((match) => match[1]);
    const cycled = [0, 1, 2, 3, 4, 5, 0, 1].map((n) => `series-${n}`);
    const eight = Array.from({ length: 8 }, (_, n) => n);

    it("cycles the colours over every radar curve and its legend", async () => {
      const curves = eight.map((n) => `  curve c${n}{1,2,3}`).join("\n");
      const { html } = await renderArticle(
        fence(`radar-beta\n  axis a, b, c\n${curves}`),
      );

      expect(colours(html, "radarCurve")).toEqual(cycled);
      expect(colours(html, "radarLegendBox")).toEqual(cycled);
    });

    it.each(["bar", "line"])(
      "cycles the colours over every xychart %s series",
      async (kind) => {
        const series = eight.map(() => `  ${kind} [1, 2]`).join("\n");
        const { html } = await renderArticle(
          fence(`xychart-beta\n  x-axis [a, b]\n${series}`),
        );

        expect(colours(html, `${kind}-plot`)).toEqual(cycled);
      },
    );
  });

  it("does not take the id of a heading", async () => {
    const { html } = await renderArticle(
      `${fence("flowchart LR\n  A --> B")}\n\n## Mermaid diagram 1`,
    );

    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  describe("a diagram that cannot be drawn", () => {
    const markdown = [
      "## Before",
      "",
      "```mermaid",
      "flowchart LR",
      "  A --> B",
      "  B -->",
      "```",
      "",
      "After the diagram.",
      "",
      fence("flowchart LR\n  C --> D"),
    ].join("\n");

    it("shows its source in a code window with the message and line", async () => {
      const { html } = await renderArticle(markdown);

      expect(html).toMatch(
        /<div class="diagram-error"><p>This diagram cannot be drawn\. Line 3, column 8: Expected a node id[^<]*<\/p><figure class="code-window">/,
      );
      expect(html).toMatch(/class="window-label">mermaid</);
      expect(html).toContain('data-line-numbers="true"');
    });

    it("highlights the line of the error in the source", async () => {
      const { html } = await renderArticle(markdown);

      const highlighted = html.match(/<span class="line highlighted">.*/g);
      expect(highlighted).toHaveLength(1);
      expect(highlighted?.[0]).toContain("B ");
      expect(highlighted?.[0]).not.toContain("A ");
    });

    it("highlights the line when the fence has extra words", async () => {
      const { html } = await renderArticle(
        "```mermaid title=Lock\nflowchart LR\n  A -->\n```",
      );

      expect(html).toContain('<span class="line highlighted">');
    });

    it("says that an empty block is empty", async () => {
      const { diagramErrors } = await renderArticle("```mermaid\n```");

      expect(diagramErrors).toEqual([
        { line: 2, message: "The diagram is empty." },
      ]);
    });

    it("renders the rest of the article", async () => {
      const { html } = await renderArticle(markdown);

      expect(html).toContain("Before");
      expect(html).toContain("After the diagram.");
      expect(html).toContain(">C</text>");
    });

    it("reports the line in the Markdown document", async () => {
      const { diagramErrors } = await renderArticle(markdown);

      expect(diagramErrors).toEqual([
        { line: 6, message: expect.stringMatching(/^Expected a node id/) },
      ]);
    });

    it("treats an unknown diagram type the same way", async () => {
      const { html, diagramErrors } = await renderArticle(fence("nonsense"));

      expect(html).toContain("diagram-error");
      expect(diagramErrors).toHaveLength(1);
      expect(diagramErrors[0].line).toBe(2);
    });
  });

  // The SVG goes into the page with dangerouslySetInnerHTML.
  it.each([
    [
      "a label",
      'flowchart LR\n  A["</text></svg><script>alert(1)</script><img src=x onerror=alert(1)>"]',
    ],
    ["a link", 'flowchart LR\n  A --> B\n  click A "javascript:alert(1)"'],
    [
      "a config directive",
      '%%{init: {"securityLevel":"loose","themeCSS":"</style><script>alert(1)</script>"}}%%\nflowchart LR\n  A --> B',
    ],
  ])("lets no markup or script through %s", async (_name, source) => {
    const { html, diagramErrors } = await renderArticle(fence(source));

    expect(diagramErrors).toEqual([]);
    expect(html).not.toMatch(/<(script|style|img|foreignObject)[\s>]/);
    expect(html).not.toContain("javascript:");
    expect(html).not.toMatch(/<[^>]*\sonerror=/);
  });

  it("does not let one diagram's settings change the next one", async () => {
    const plain = fence("flowchart LR\n  A --> B");
    const alone = await renderArticle(plain);

    await renderArticle(
      fence("---\nconfig:\n  theme: forest\n---\nflowchart LR\n  A --> B"),
    );

    expect((await renderArticle(plain)).html).toBe(alone.html);
  });
});

describe("renderArticle: link and image URLs", () => {
  it.each([
    ["a link", "[x](javascript:alert(1))"],
    ["mixed case", "[x](JaVaScRiPt:alert(1))"],
    ["an encoded colon", "[x](javascript&colon;alert(1))"],
    ["an autolink", "<javascript:alert(1)>"],
    ["a reference link", "[x][r]\n\n[r]: vbscript:msgbox"],
    ["a data URL", "[x](data:text/html,hi)"],
    ["another scheme", "[x](file:///etc/passwd)"],
    ["an image", "![x](javascript:alert(1))"],
    ["a data image", "![x](data:image/png;base64,AAAA)"],
    [
      "a diagram image",
      'flowchart LR\n  A@{ img: "data:image/png;base64,AAAA", w: 60, h: 60 }',
    ],
  ])("renders %s without the URL", async (name, source) => {
    const markdown =
      name === "a diagram image" ? "```mermaid\n" + source + "\n```" : source;

    const { html } = await renderArticle(markdown);

    expect(html).not.toMatch(/\s(href|src|xlink:href)="(?!#)/);
  });

  it.each([
    ["/posts/a", "/posts/a"],
    ["other-post?x=1:2", "other-post?x=1:2"],
    ["#part", "#part"],
    ["http://example.com", "http://example.com"],
    ["HTTPS://example.com", "HTTPS://example.com"],
    ["mailto:me@example.com", "mailto:me@example.com"],
  ])("keeps %s", async (url, kept) => {
    const { html } = await renderArticle(`[x](${url}) ![y](${url})`);

    expect(html).toContain(`href="${kept}"`);
    expect(html).toContain(`src="${kept}"`);
  });
});
