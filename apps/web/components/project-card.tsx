import { ArrowUpRight } from "lucide-react";
import type { Project } from "@/lib/api/projects";
import { Badge } from "./ui/badge";
import { GithubIcon } from "./brand-icons";
import { buttonVariants } from "./ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "./ui/card";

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
