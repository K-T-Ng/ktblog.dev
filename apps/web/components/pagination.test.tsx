import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Pagination } from "./pagination";

describe("Pagination", () => {
  it("renders nothing for a single page", () => {
    const html = renderToStaticMarkup(
      <Pagination page={0} totalPages={1} basePath="/posts" />,
    );

    expect(html).toBe("");
  });

  it("links only forward on the first page", () => {
    const html = renderToStaticMarkup(
      <Pagination page={0} totalPages={3} basePath="/posts" />,
    );

    expect(html).toContain('href="/posts?page=1"');
    expect(html).toContain("page 1 / 3");
    expect(html).not.toContain(`rel="prev"`);
  });

  it("links back to the bare path from the second page", () => {
    const html = renderToStaticMarkup(
      <Pagination page={1} totalPages={2} basePath="/posts" />,
    );

    expect(html).toContain('href="/posts"');
    expect(html).not.toContain(`rel="next"`);
  });

  it("can name its links after another order", () => {
    const html = renderToStaticMarkup(
      <Pagination
        page={1}
        totalPages={3}
        basePath="/admin/projects"
        labels={{ previous: "Previous", next: "Next" }}
      />,
    );

    expect(html).toContain("← Previous");
    expect(html).toContain("Next →");
    expect(html).not.toContain("Newer");
    expect(html).not.toContain("Older");
  });
});
