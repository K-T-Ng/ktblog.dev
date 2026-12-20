import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EmptyState } from "./empty-state";

describe("EmptyState", () => {
  it("shows the message in a dashed box", () => {
    const html = renderToStaticMarkup(
      <EmptyState>No posts yet. The author is probably napping.</EmptyState>,
    );

    expect(html).toContain("No posts yet. The author is probably napping.");
    expect(html).toContain("border-dashed");
    expect(html).toContain("<svg");
  });
});
