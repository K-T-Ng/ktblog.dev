import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PostStatus } from "@/components/admin/post-status";
import { PostTableSkeleton } from "@/components/admin/post-table-skeleton";
import { fetchAdminPost } from "@/lib/api/admin";
import { requireAdmin } from "@/lib/auth/require-admin";
import { parseItemId } from "@/lib/item-id";

export const metadata: Metadata = {
  title: "Edit post",
  robots: { index: false },
};

type Params = PageProps<"/admin/posts/[id]">["params"];

// Shows which post is open; the editor takes this place.
async function AdminPost({ params }: { params: Params }) {
  const { id } = await params;
  await requireAdmin(`/admin/posts/${encodeURIComponent(id)}`);
  const itemId = parseItemId(id);
  const post = itemId === null ? null : await fetchAdminPost(itemId);
  if (!post) notFound();

  return (
    <>
      <Link
        href="/admin/posts"
        className="text-muted-foreground hover:text-foreground font-mono text-sm"
      >
        ← Posts
      </Link>
      <h1 className="font-heading my-3 text-3xl font-extrabold tracking-tight">
        {post.title || "Untitled"}
      </h1>
      <PostStatus status={post.status} />
      <p className="text-muted-foreground mt-6">
        The editor is not available yet.
      </p>
    </>
  );
}

export default function AdminPostPage({ params }: { params: Params }) {
  return (
    <section>
      <Suspense fallback={<PostTableSkeleton />}>
        <AdminPost params={params} />
      </Suspense>
    </section>
  );
}
