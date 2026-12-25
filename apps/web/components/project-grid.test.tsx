import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ProjectGrid } from "./project-grid";

describe("ProjectGrid", () => {
  it("shows two projects that share a name once each", () => {
    const project = { name: "Twin", description: "d", techTags: [], links: [] };

    render(
      <ProjectGrid
        projects={[
          { ...project, summary: "First twin" },
          { ...project, summary: "Second twin" },
        ]}
      />,
    );

    expect(screen.getAllByText("First twin")).toHaveLength(1);
    expect(screen.getAllByText("Second twin")).toHaveLength(1);
  });
});
