import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { AdminListHeader } from "./admin-list-header";

describe("AdminListHeader", () => {
  it("links the admin lists and marks the current one", () => {
    render(<AdminListHeader current="projects" />);

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Admin");
    expect(screen.getByText("~/admin/projects")).toBeTruthy();
    const posts = screen.getByRole("link", { name: "Posts" });
    const projects = screen.getByRole("link", { name: "Projects" });
    expect(posts.getAttribute("href")).toBe("/admin/posts");
    expect(posts.hasAttribute("aria-current")).toBe(false);
    expect(projects.getAttribute("href")).toBe("/admin/projects");
    expect(projects.getAttribute("aria-current")).toBe("page");
    const about = screen.getByRole("link", { name: "About" });
    expect(about.getAttribute("href")).toBe("/admin/about");
    const comments = screen.getByRole("link", { name: "Comments" });
    expect(comments.getAttribute("href")).toBe("/admin/comments");
  });
});
