import { render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ cacheLife: vi.fn() }));
vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("@/lib/api/posts", () => ({
  fetchPostPage: vi.fn().mockResolvedValue({
    items: [
      {
        slug: "a",
        title: "Post A",
        summary: "s",
        publishedAt: "2026-01-01T00:00:00Z",
      },
    ],
    page: 0,
    size: 5,
    totalItems: 1,
    totalPages: 1,
  }),
}));
vi.mock("@/lib/api/projects", () => ({
  fetchProjects: vi.fn().mockResolvedValue([]),
}));

import { fetchPostPage } from "@/lib/api/posts";
import { fetchProjects } from "@/lib/api/projects";
import { LatestPosts, FeaturedProjects } from "./home-sections";

describe("home sections", () => {
  it("renders the 5 newest posts with h3 titles and a link to all posts", async () => {
    const html = renderToStaticMarkup(await LatestPosts());
    expect(fetchPostPage).toHaveBeenCalledWith(0, 5);
    expect(html).toContain("Latest posts");
    expect(html).toContain("<h3");
    expect(html).toContain("Post A");
    expect(html).toContain('href="/posts"');
  });

  it("shows an empty state when there are no projects", async () => {
    const html = renderToStaticMarkup(await FeaturedProjects());
    expect(html).toContain("Projects");
    expect(html).toContain('href="/projects"');
    expect(html).toContain("No projects yet");
  });

  it("shows two projects that share a name once each", async () => {
    const project = { name: "Twin", description: "d", techTags: [], links: [] };
    vi.mocked(fetchProjects).mockResolvedValueOnce([
      { ...project, summary: "First twin" },
      { ...project, summary: "Second twin" },
    ]);

    render(await FeaturedProjects());

    expect(screen.getAllByText("First twin")).toHaveLength(1);
    expect(screen.getAllByText("Second twin")).toHaveLength(1);
  });
});
