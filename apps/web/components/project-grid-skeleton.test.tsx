import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ProjectGridSkeleton } from "./project-grid-skeleton";

describe("ProjectGridSkeleton", () => {
  it("renders the requested number of cards, hidden from assistive tech", () => {
    const html = renderToStaticMarkup(<ProjectGridSkeleton count={4} />);

    expect(html.match(/<li/g)).toHaveLength(4);
    expect(html).toContain("motion-reduce:animate-none");
    expect(html).toContain("Loading projects");
  });
});
