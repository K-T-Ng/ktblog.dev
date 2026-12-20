import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SiteHeader } from "./site-header";

describe("SiteHeader", () => {
  it("links to the main sections inside a labelled navigation", () => {
    const html = renderToStaticMarkup(<SiteHeader />);

    expect(html).toContain('aria-label="Main"');
    for (const path of ["/", "/posts", "/projects", "/about"]) {
      expect(html).toContain(`href="${path}"`);
    }
  });

  it("ends with a theme menu trigger", () => {
    const html = renderToStaticMarkup(<SiteHeader />);

    expect(html).toContain('aria-label="Theme"');
    expect(html.indexOf('aria-label="Theme"')).toBeGreaterThan(
      html.indexOf('aria-label="Main"'),
    );
  });
});
