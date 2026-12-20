import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DateLabel } from "./date-label";

describe("DateLabel", () => {
  it("renders the UTC date as YYYY-MM-DD in mono, muted", () => {
    const html = renderToStaticMarkup(
      <DateLabel isoDate="2026-03-09T23:30:00Z" />,
    );

    expect(html).toContain(">2026-03-09</time>");
    expect(html).toContain('dateTime="2026-03-09T23:30:00Z"');
    expect(html).toContain("font-mono");
    expect(html).toContain("text-muted-foreground");
  });
});
