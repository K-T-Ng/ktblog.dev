import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { AdminListHeader } from "@/components/admin/admin-list-header";
import { AdminListSkeleton } from "@/components/admin/admin-list-skeleton";
import { NewDraftButton } from "@/components/admin/new-draft-button";
import { ProjectTable } from "@/components/admin/project-table";
import { EmptyState } from "@/components/empty-state";
import { Pagination } from "@/components/pagination";
import { fetchAdminProjectPage } from "@/lib/api/admin";
import { requireAdmin } from "@/lib/auth/require-admin";
import { isPageNumberAllowed, parsePageNumber } from "@/lib/page-number";

export const metadata: Metadata = {
  title: "Admin projects",
  robots: { index: false },
};

const skeleton = <AdminListSkeleton label="Loading projects…" />;

type SearchParams = PageProps<"/admin/projects">["searchParams"];

async function ProjectList({ page }: { page: number }) {
  const { items, totalPages } = await fetchAdminProjectPage(page);

  if (page > 0 && page >= totalPages) notFound();
  if (items.length === 0) {
    return <EmptyState>No projects yet.</EmptyState>;
  }

  return (
    <>
      <p className="text-muted-foreground mb-3 text-sm">
        The first 3 published projects are on the home page. Moves take effect
        at once.
      </p>
      <ProjectTable
        projects={items}
        startsList={page === 0}
        endsList={page === totalPages - 1}
      />
      <Pagination
        page={page}
        totalPages={totalPages}
        basePath="/admin/projects"
        labels={{ previous: "Previous", next: "Next" }}
      />
    </>
  );
}

// Nothing of the admin area is rendered before the access rule has passed.
async function AdminProjects({ searchParams }: { searchParams: SearchParams }) {
  const page = parsePageNumber((await searchParams).page);
  await requireAdmin(
    page === 0 ? "/admin/projects" : `/admin/projects?page=${page}`,
  );
  if (!isPageNumberAllowed(page)) notFound();

  return (
    <>
      <AdminListHeader current="projects">
        <NewDraftButton kind="project" />
      </AdminListHeader>
      <Suspense key={page} fallback={skeleton}>
        <ProjectList page={page} />
      </Suspense>
    </>
  );
}

export default function AdminProjectsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <section>
      <Suspense fallback={skeleton}>
        <AdminProjects searchParams={searchParams} />
      </Suspense>
    </section>
  );
}
