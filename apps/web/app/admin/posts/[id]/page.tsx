import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PostEditor } from "@/components/admin/post-editor";
import { AdminListSkeleton } from "@/components/admin/admin-list-skeleton";
import { fetchAdminPost } from "@/lib/api/admin";
import { requireAdmin } from "@/lib/auth/require-admin";
import { parseItemId } from "@/lib/item-id";

export const metadata: Metadata = {
  title: "Edit post",
  robots: { index: false },
};

type Params = PageProps<"/admin/posts/[id]">["params"];

async function AdminPost({ params }: { params: Params }) {
  const { id } = await params;
  await requireAdmin(`/admin/posts/${encodeURIComponent(id)}`);
  const itemId = parseItemId(id);
  const post = itemId === null ? null : await fetchAdminPost(itemId);
  if (!post) notFound();

  return <PostEditor key={post.id} post={post} />;
}

export default function AdminPostPage({ params }: { params: Params }) {
  return (
    <section>
      <Suspense fallback={<AdminListSkeleton label="Loading posts…" />}>
        <AdminPost params={params} />
      </Suspense>
    </section>
  );
}
