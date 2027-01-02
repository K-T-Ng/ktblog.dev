import { redirect } from "next/navigation";

import { EmptyState } from "@/components/empty-state";
import { Pagination } from "@/components/pagination";
import { fetchAdminCommentPage } from "@/lib/api/admin";

import { CommentTable } from "./comment-table";

const PATH = "/admin/comments";

export const commentsPagePath = (page: number) =>
  page === 0 ? PATH : `${PATH}?page=${page}`;

/** One page of all comments, newest first. */
export async function CommentList({
  page,
  userId,
}: {
  page: number;
  /** The admin who is looking. */
  userId: number;
}) {
  const { items, totalPages } = await fetchAdminCommentPage(page);

  // Deleting the last comment of the last page leaves it past the end.
  if (page > 0 && page >= totalPages) {
    redirect(commentsPagePath(Math.max(totalPages - 1, 0)));
  }
  if (items.length === 0) return <EmptyState>No comments yet.</EmptyState>;

  return (
    <>
      <div className="border-y">
        <CommentTable
          comments={items}
          path={commentsPagePath(page)}
          userId={userId}
        />
      </div>
      <Pagination page={page} totalPages={totalPages} basePath={PATH} />
    </>
  );
}
