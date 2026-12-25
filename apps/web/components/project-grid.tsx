import type { Project } from "@/lib/api/projects";
import { cn } from "@/lib/utils";
import { ProjectCard } from "./project-card";

export function ProjectGrid({
  projects,
  className,
}: {
  projects: Project[];
  className?: string;
}) {
  return (
    <ul className={cn("grid grid-cols-1 gap-4 md:grid-cols-2", className)}>
      {projects.map((project, position) => (
        // Names are not unique and the response has no id.
        <li key={`${position}-${project.name}`}>
          <ProjectCard project={project} />
        </li>
      ))}
    </ul>
  );
}
