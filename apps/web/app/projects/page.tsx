import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { EmptyState } from "@/components/empty-state";
import { ProjectCard } from "@/components/project-card";
import { ProjectGridSkeleton } from "@/components/project-grid-skeleton";
import { fetchProjects } from "@/lib/api/projects";

export const metadata: Metadata = {
  title: "Projects",
  description: "Projects built by K-T-Ng.",
  openGraph: { title: "Projects", description: "Projects built by K-T-Ng." },
};

async function ProjectList() {
  await connection();
  const projects = await fetchProjects();

  if (projects.length === 0) {
    return (
      <EmptyState>No projects yet. Something is brewing at 2 a.m.</EmptyState>
    );
  }

  return (
    <ul className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
      {projects.map((project) => (
        <li key={project.name}>
          <ProjectCard project={project} />
        </li>
      ))}
    </ul>
  );
}

export default function ProjectsPage() {
  return (
    <section>
      <p className="text-muted-foreground font-mono text-sm">~/projects</p>
      <h1 className="font-heading text-4xl font-extrabold tracking-tight md:text-5xl">
        Projects
      </h1>
      <Suspense fallback={<ProjectGridSkeleton count={4} />}>
        <ProjectList />
      </Suspense>
    </section>
  );
}
