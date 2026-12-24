import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PostTable } from "./post-table";

const base = { changedAt: "2026-12-22T10:00:00Z" };

describe("PostTable", () => {
  it("lists each post with its title, status and dates", () => {
    render(
      <PostTable
        posts={[
          {
            ...base,
            id: 1,
            title: "Edit locks",
            status: "published_with_changes",
            publishedAt: "2026-12-20T09:00:00Z",
          },
          { ...base, id: 2, title: "", status: "draft", publishedAt: null },
          {
            ...base,
            id: 3,
            title: "Observing",
            status: "published",
            publishedAt: "2026-12-18T09:00:00Z",
          },
        ]}
      />,
    );

    const [, changed, draft, published] = screen.getAllByRole("row");
    const link = within(changed).getByRole("link", { name: "Edit locks" });
    expect(link.getAttribute("href")).toBe("/admin/posts/1");
    expect(changed.textContent).toContain("Published");
    expect(changed.textContent).toContain("Unpublished changes");
    expect(changed.textContent).toContain("2026-12-20");
    expect(changed.textContent).toContain("2026-12-22");
    expect(within(draft).getByRole("link", { name: "Untitled" })).toBeTruthy();
    expect(draft.textContent).toContain("Draft");
    expect(draft.textContent).toContain("—");
    expect(published.textContent).toContain("Published");
    expect(published.textContent).not.toContain("Unpublished changes");
  });
});
