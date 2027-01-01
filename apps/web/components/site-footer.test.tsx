import { renderToReadableStream } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SiteFooter } from "./site-footer";

// Server Components may be async (the year is read inside a cache scope).
async function render() {
  const stream = await renderToReadableStream(<SiteFooter />);
  await stream.allReady;
  const html = await new Response(stream).text();
  return html.replaceAll("<!-- -->", "");
}

describe("SiteFooter", () => {
  it("shows the copyright with the current year and the licences", async () => {
    const html = await render();

    expect(html).toContain(`© ${new Date().getFullYear()} K-T-Ng`);
    expect(html).toContain("MIT");
    expect(html).toContain("CC BY 4.0");
  });

  it("links to the privacy page", async () => {
    expect(await render()).toMatch(/<a[^>]*href="\/privacy"[^>]*>Privacy<\/a>/);
  });

  it("links to GitHub and Instagram", async () => {
    const html = await render();

    expect(html).toContain('href="https://github.com/K-T-Ng"');
    expect(html).toContain('href="https://www.instagram.com/kuoktong_ng/"');
    expect(html).toContain('aria-label="GitHub"');
    expect(html).toContain('aria-label="Instagram"');
  });
});
