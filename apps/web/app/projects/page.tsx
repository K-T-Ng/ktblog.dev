import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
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
    return <p className="text-muted-foreground mt-6">No projects yet.</p>;
  }

  return (
    <ul className="mt-6 space-y-8">
      {projects.map((project) => (
        <li key={project.name}>
          <article>
            <h2 className="font-heading text-xl font-semibold">
              {project.name}
            </h2>
            <p className="mt-2">{project.summary}</p>
            <p className="text-muted-foreground mt-2 text-sm">
              {project.description}
            </p>
            {project.techTags.length > 0 && (
              <ul
                aria-label="Technologies"
                className="mt-2 flex flex-wrap gap-2 text-xs"
              >
                {project.techTags.map((tag) => (
                  <li key={tag} className="rounded-md border px-2 py-0.5">
                    {tag}
                  </li>
                ))}
              </ul>
            )}
            {project.links.length > 0 && (
              <ul className="mt-2 space-y-1 text-sm">
                {project.links.map((link) => (
                  <li key={link}>
                    <a
                      href={link}
                      rel="noopener noreferrer"
                      className="hover:underline"
                    >
                      {link}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </article>
        </li>
      ))}
    </ul>
  );
}

export default function ProjectsPage() {
  return (
    <section>
      <h1 className="font-heading text-3xl font-semibold tracking-tight">
        Projects
      </h1>
      <Suspense fallback={<p className="mt-6">Loading projects…</p>}>
        <ProjectList />
      </Suspense>
    </section>
  );
}
