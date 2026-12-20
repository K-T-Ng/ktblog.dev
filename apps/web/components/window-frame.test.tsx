import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { WindowFrame } from "./window-frame";

describe("WindowFrame", () => {
  it("renders a title bar with the label above the body", () => {
    const html = renderToStaticMarkup(
      <WindowFrame title="on-this-page">body text</WindowFrame>,
    );

    expect(html).toContain("window-bar");
    expect(html).toContain("on-this-page");
    expect(html).toContain("body text");
    expect(html.indexOf("on-this-page")).toBeLessThan(
      html.indexOf("body text"),
    );
  });
});
