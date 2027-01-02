import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { AdminListSkeleton } from "@/components/admin/admin-list-skeleton";
import { CommentList, commentsPagePath } from "@/components/admin/comment-list";
import { CommentsFrame } from "@/components/admin/comments-frame";
import { requireAdmin } from "@/lib/auth/require-admin";
import { isPageNumberAllowed, parsePageNumber } from "@/lib/page-number";

export const metadata: Metadata = {
  title: "Admin comments",
  robots: { index: false },
};

const skeleton = <AdminListSkeleton label="Loading comments…" />;

type SearchParams = PageProps<"/admin/comments">["searchParams"];

// Nothing of the admin area is rendered before the access rule has passed.
async function AdminComments({ searchParams }: { searchParams: SearchParams }) {
  const page = parsePageNumber((await searchParams).page);
  const path = commentsPagePath(page);
  const admin = await requireAdmin(path);
  if (!isPageNumberAllowed(page)) notFound();

  return (
    <CommentsFrame view="All comments" returnPath={path}>
      <Suspense key={page} fallback={skeleton}>
        <CommentList page={page} userId={admin.id} />
      </Suspense>
    </CommentsFrame>
  );
}

export default function AdminCommentsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <section>
      <Suspense fallback={skeleton}>
        <AdminComments searchParams={searchParams} />
      </Suspense>
    </section>
  );
}
