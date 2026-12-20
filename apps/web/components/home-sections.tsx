import Link from "next/link";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { fetchPostPage } from "@/lib/api/posts";
import { fetchProjects } from "@/lib/api/projects";
import { EmptyState } from "./empty-state";
import { PostListItem } from "./post-list-item";
import { ProjectCard } from "./project-card";

const LATEST_POST_COUNT = 5;
const FEATURED_PROJECT_COUNT = 3;

function SectionHeader({
  title,
  href,
  linkLabel,
}: {
  title: string;
  href: string;
  linkLabel: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <h2 className="font-heading text-2xl font-bold">{title}</h2>
      <Link href={href} className="text-primary text-sm hover:underline">
        {linkLabel}
      </Link>
    </div>
  );
}

function HomeSection({
  header,
  children,
}: {
  header: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="mt-12">
      {header}
      {children}
    </section>
  );
}

export async function LatestPosts() {
  await connection();
  const { items } = await fetchPostPage(0, LATEST_POST_COUNT);
  return (
    <HomeSection
      header={
        <SectionHeader
          title="Latest posts"
          href="/posts"
          linkLabel="All posts →"
        />
      }
    >
      {items.length === 0 ? (
        <EmptyState>No posts yet. The author is probably napping.</EmptyState>
      ) : (
        <ul className="mt-4 divide-y border-y">
          {items.map((post) => (
            <li key={post.slug}>
              <PostListItem post={post} headingLevel={3} />
            </li>
          ))}
        </ul>
      )}
    </HomeSection>
  );
}

export async function FeaturedProjects() {
  await connection();
  const projects = (await fetchProjects()).slice(0, FEATURED_PROJECT_COUNT);
  return (
    <HomeSection
      header={
        <SectionHeader
          title="Projects"
          href="/projects"
          linkLabel="All projects →"
        />
      }
    >
      {projects.length === 0 ? (
        <EmptyState>No projects yet. Something is brewing at 2 a.m.</EmptyState>
      ) : (
        <ul className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          {projects.map((project) => (
            <li key={project.name}>
              <ProjectCard project={project} />
            </li>
          ))}
        </ul>
      )}
    </HomeSection>
  );
}
