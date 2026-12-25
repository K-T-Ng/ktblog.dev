import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { AdminListSkeleton } from "@/components/admin/admin-list-skeleton";
import { ProjectEditor } from "@/components/admin/project-editor";
import { fetchAdminProject } from "@/lib/api/admin";
import { requireAdmin } from "@/lib/auth/require-admin";
import { parseItemId } from "@/lib/item-id";

export const metadata: Metadata = {
  title: "Edit project",
  robots: { index: false },
};

type Params = PageProps<"/admin/projects/[id]">["params"];

async function AdminProject({ params }: { params: Params }) {
  const { id } = await params;
  await requireAdmin(`/admin/projects/${encodeURIComponent(id)}`);
  const itemId = parseItemId(id);
  const project = itemId === null ? null : await fetchAdminProject(itemId);
  if (!project) notFound();

  return <ProjectEditor key={project.id} project={project} />;
}

export default function AdminProjectPage({ params }: { params: Params }) {
  return (
    <section>
      <Suspense fallback={<AdminListSkeleton label="Loading projects…" />}>
        <AdminProject params={params} />
      </Suspense>
    </section>
  );
}
