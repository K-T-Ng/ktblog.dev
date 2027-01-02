import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { AdminListHeader } from "@/components/admin/admin-list-header";
import { AdminListSkeleton } from "@/components/admin/admin-list-skeleton";
import { CommentList, commentsPagePath } from "@/components/admin/comment-list";
import { PauseSwitch } from "@/components/admin/pause-switch";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { fetchCommentSettings } from "@/lib/api/admin";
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
  const { paused } = await fetchCommentSettings();

  return (
    <>
      <AdminListHeader current="comments">
        <PauseSwitch paused={paused} returnPath={path} />
      </AdminListHeader>
      {paused ? (
        <Alert role="status" className="mb-4">
          <AlertDescription>
            Comments are paused. Readers can still read, like and delete.
          </AlertDescription>
        </Alert>
      ) : null}
      <h2 className="font-heading mb-2 text-xl font-bold">All comments</h2>
      <Suspense key={page} fallback={skeleton}>
        <CommentList page={page} userId={admin.id} />
      </Suspense>
    </>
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
