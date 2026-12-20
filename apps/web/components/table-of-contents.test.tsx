import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TableOfContents } from "./table-of-contents";

const headings = [
  { id: "intro", text: "Intro", depth: 2 as const },
  { id: "details", text: "Details", depth: 3 as const },
  { id: "wrap-up", text: "Wrap up", depth: 2 as const },
];

describe("TableOfContents", () => {
  it("lists every heading in order, then Top", () => {
    const html = renderToStaticMarkup(<TableOfContents headings={headings} />);

    const positions = ["#intro", "#details", "#wrap-up", "Top ↑"].map((s) =>
      html.indexOf(s),
    );
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });

  it("indents h3 entries only", () => {
    const html = renderToStaticMarkup(<TableOfContents headings={headings} />);

    expect(html).toContain('data-depth="3"');
    expect(html.match(/data-depth="2"/g)).toHaveLength(2);
  });

  it("labels the navigation", () => {
    const html = renderToStaticMarkup(<TableOfContents headings={headings} />);

    expect(html).toContain('aria-label="On this page"');
  });

  it("shows only Top when the post has no h2 or h3", () => {
    const html = renderToStaticMarkup(<TableOfContents headings={[]} />);

    expect(html).toContain("Top ↑");
    expect(html).not.toContain('href="#');
  });
});
