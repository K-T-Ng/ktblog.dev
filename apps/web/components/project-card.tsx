import { ArrowUpRight } from "lucide-react";
import type { Project } from "@/lib/api/projects";
import { Badge } from "./ui/badge";
import { buttonVariants } from "./ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "./ui/card";

function GithubIcon() {
  return (
    <svg
      data-icon="github"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.1.79-.25.79-.56v-2c-3.2.7-3.87-1.54-3.87-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.04-.71.08-.7.08-.7 1.16.08 1.76 1.19 1.76 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.42-2.69 5.39-5.25 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
    </svg>
  );
}

function linkLabel(href: string): string {
  if (!URL.canParse(href)) {
    return href;
  }
  const { protocol, hostname } = new URL(href);
  return protocol === "http:" || protocol === "https:" ? hostname : href;
}

function ProjectLink({ href }: { href: string }) {
  const hostname = linkLabel(href);

  return (
    <a
      href={href}
      rel="noopener noreferrer"
      className={buttonVariants({ variant: "outline", size: "sm" })}
    >
      {hostname === "github.com" ? (
        <GithubIcon />
      ) : (
        <ArrowUpRight aria-hidden="true" />
      )}
      {hostname}
    </a>
  );
}

export function ProjectCard({ project }: { project: Project }) {
  return (
    <Card className="hover:ring-primary h-full transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0">
      <CardHeader>
        <CardTitle className="font-heading text-lg">
          <h2>{project.name}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-2">
        <p>{project.summary}</p>
        <p className="text-muted-foreground">{project.description}</p>
        {project.techTags.length > 0 && (
          <ul aria-label="Technologies" className="mt-1 flex flex-wrap gap-2">
            {project.techTags.map((tag) => (
              <li key={tag}>
                <Badge variant="secondary" className="font-mono">
                  {tag}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
      {project.links.length > 0 && (
        <CardFooter className="mt-auto flex flex-wrap gap-2">
          {project.links.map((link) => (
            <ProjectLink key={link} href={link} />
          ))}
        </CardFooter>
      )}
    </Card>
  );
}
