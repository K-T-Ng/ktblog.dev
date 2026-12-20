import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import NotFound, { metadata } from "./not-found";

describe("NotFound", () => {
  it("tells the reader the page is asleep and links home", () => {
    const html = renderToStaticMarkup(<NotFound />);

    expect(html).toContain("404 · zzz");
    expect(html).toContain("This page is still asleep.");
    expect(html).toContain("Take me home");
    expect(html).toContain('href="/"');
  });

  it("sets the title", () => {
    expect(metadata.title).toBe("Not found");
  });
});
