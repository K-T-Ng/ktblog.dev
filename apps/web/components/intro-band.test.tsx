import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { site } from "@/lib/site";
import { IntroBand } from "./intro-band";

describe("IntroBand", () => {
  const html = renderToStaticMarkup(<IntroBand />);

  it("renders the prompt, name and tagline", () => {
    expect(html).toContain("~/ktblog.dev $ whoami");
    expect(html).toContain("<h1");
    expect(html).toContain(site.owner);
    expect(html).toContain(site.tagline);
  });

  it("links to GitHub and Instagram", () => {
    expect(html).toContain(`href="${site.social.github}"`);
    expect(html).toContain(`href="${site.social.instagram}"`);
  });

  it("renders about 40 decorative stars that stop under reduced motion", () => {
    expect(html.match(/data-star/g)).toHaveLength(40);
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain("motion-reduce:animate-none");
  });
});
