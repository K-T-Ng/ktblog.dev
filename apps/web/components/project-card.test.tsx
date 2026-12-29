import { render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ProjectCard } from "./project-card";

const project = {
  name: "ktblog.dev",
  summary: "Personal site",
  description: "Monorepo with Next.js and Spring Boot",
  techTags: ["Next.js", "Kotlin"],
  links: ["https://github.com/K-T-Ng/ktblog.dev", "https://example.com/demo"],
};

describe("ProjectCard", () => {
  it("shows name, summary, description and tech tags", () => {
    const html = renderToStaticMarkup(<ProjectCard project={project} />);

    expect(html).toContain("ktblog.dev");
    expect(html).toContain("Personal site");
    expect(html).toContain("Monorepo with Next.js and Spring Boot");
    expect(html).toContain("Next.js");
    expect(html).toContain("Kotlin");
  });

  it("shows the hostname with the GitHub icon for github.com links", () => {
    const html = renderToStaticMarkup(<ProjectCard project={project} />);

    expect(html).toMatch(
      /<a[^>]*href="https:\/\/github.com\/K-T-Ng\/ktblog.dev"[^>]*rel="noopener noreferrer"[^>]*>.*data-icon="github".*github\.com<\/a>/,
    );
  });

  it("shows the hostname with an arrow icon for other links", () => {
    const html = renderToStaticMarkup(<ProjectCard project={project} />);

    expect(html).toMatch(
      /href="https:\/\/example.com\/demo".*example\.com<\/a>/,
    );
    expect(html.match(/data-icon="github"/g)).toHaveLength(1);
    expect(html.match(/lucide-arrow-up-right/g)).toHaveLength(1);
  });

  it("falls back to the raw link text when a link is not a valid http(s) URL", () => {
    const html = renderToStaticMarkup(
      <ProjectCard
        project={{
          ...project,
          links: ["github.com/foo", "mailto:me@example.com"],
        }}
      />,
    );

    expect(html).toMatch(/href="github.com\/foo"[^>]*>.*github.com\/foo<\/a>/);
    expect(html).toMatch(
      /href="mailto:me@example.com"[^>]*>.*mailto:me@example.com<\/a>/,
    );
    expect(html).not.toContain('data-icon="github"');
  });

  it("omits tags and links when there are none", () => {
    const html = renderToStaticMarkup(
      <ProjectCard project={{ ...project, techTags: [], links: [] }} />,
    );

    expect(html).not.toContain("<a");
    expect(html).not.toContain("Technologies");
  });

  it("lists a repeated tag or link once", () => {
    render(
      <ProjectCard
        project={{
          ...project,
          techTags: ["Kotlin", "Kotlin"],
          links: ["https://example.com", "https://example.com"],
        }}
      />,
    );

    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getAllByRole("link")).toHaveLength(1);
  });
});
