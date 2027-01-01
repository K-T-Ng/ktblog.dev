import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PostMeta } from "./post-meta";

const text = (updatedAt?: string | null) => {
  const box = document.createElement("div");
  box.innerHTML = renderToStaticMarkup(
    <PostMeta
      publishedAt="2026-12-20T08:00:00Z"
      updatedAt={updatedAt}
      readingMinutes={5}
    />,
  );
  return box.textContent;
};

describe("PostMeta", () => {
  it("shows the first publish date and the reading time", () => {
    expect(text(null)).toBe("2026-12-20 · 5 min read");
  });

  it("adds the date of the last change once there is one", () => {
    expect(text("2026-12-23T08:00:00Z")).toBe(
      "2026-12-20 · updated 2026-12-23 · 5 min read",
    );
  });
});

describe("PostMeta additions", () => {
  it("ends the same line with what it is given", () => {
    const html = renderToStaticMarkup(
      <PostMeta publishedAt="2026-12-20T08:00:00Z" readingMinutes={5}>
        <span>more</span>
      </PostMeta>,
    );

    expect(html).toContain("min read<span>more</span></p>");
  });
});
