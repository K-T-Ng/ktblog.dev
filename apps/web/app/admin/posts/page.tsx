import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { AdminListHeader } from "@/components/admin/admin-list-header";
import { AdminListSkeleton } from "@/components/admin/admin-list-skeleton";
import { NewDraftButton } from "@/components/admin/new-draft-button";
import { PostTable } from "@/components/admin/post-table";
import { EmptyState } from "@/components/empty-state";
import { Pagination } from "@/components/pagination";
import { fetchAdminPostPage } from "@/lib/api/admin";
import { requireAdmin } from "@/lib/auth/require-admin";
import { isPageNumberAllowed, parsePageNumber } from "@/lib/page-number";

export const metadata: Metadata = {
  title: "Admin posts",
  robots: { index: false },
};

const skeleton = <AdminListSkeleton label="Loading posts…" />;

type SearchParams = PageProps<"/admin/posts">["searchParams"];

async function PostList({ page }: { page: number }) {
  const { items, totalPages } = await fetchAdminPostPage(page);

  if (page > 0 && page >= totalPages) notFound();
  if (items.length === 0) {
    return <EmptyState>No posts yet. Start the first one.</EmptyState>;
  }

  return (
    <>
      <div className="border-y">
        <PostTable posts={items} />
      </div>
      <Pagination page={page} totalPages={totalPages} basePath="/admin/posts" />
    </>
  );
}

// Nothing of the admin area is rendered before the access rule has passed.
async function AdminPosts({ searchParams }: { searchParams: SearchParams }) {
  const page = parsePageNumber((await searchParams).page);
  await requireAdmin(page === 0 ? "/admin/posts" : `/admin/posts?page=${page}`);
  if (!isPageNumberAllowed(page)) notFound();

  return (
    <>
      <AdminListHeader current="posts">
        <NewDraftButton kind="post" />
      </AdminListHeader>
      <Suspense key={page} fallback={skeleton}>
        <PostList page={page} />
      </Suspense>
    </>
  );
}

export default function AdminPostsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <section>
      <Suspense fallback={skeleton}>
        <AdminPosts searchParams={searchParams} />
      </Suspense>
    </section>
  );
}
