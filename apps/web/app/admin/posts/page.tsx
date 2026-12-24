import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { NewPostButton } from "@/components/admin/new-post-button";
import { PostTable } from "@/components/admin/post-table";
import { PostTableSkeleton } from "@/components/admin/post-table-skeleton";
import { EmptyState } from "@/components/empty-state";
import { Pagination } from "@/components/pagination";
import { fetchAdminPostPage } from "@/lib/api/admin";
import { requireAdmin } from "@/lib/auth/require-admin";
import { isPageNumberAllowed, parsePageNumber } from "@/lib/page-number";

export const metadata: Metadata = {
  title: "Admin posts",
  robots: { index: false },
};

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
      <p className="text-muted-foreground font-mono text-sm">~/admin/posts</p>
      <h1 className="font-heading text-4xl font-extrabold tracking-tight md:text-5xl">
        Admin
      </h1>
      <div className="my-6 flex justify-end">
        <NewPostButton />
      </div>
      <Suspense key={page} fallback={<PostTableSkeleton />}>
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
      <Suspense fallback={<PostTableSkeleton />}>
        <AdminPosts searchParams={searchParams} />
      </Suspense>
    </section>
  );
}
