import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EmptyState } from "@/components/empty-state";
import { Pagination } from "@/components/pagination";
import { PostListItem } from "@/components/post-list-item";
import { PostListSkeleton } from "@/components/post-list-skeleton";
import { fetchPostPage } from "@/lib/api/posts";
import { isPageNumberAllowed, parsePageNumber } from "@/lib/page-number";

export const metadata: Metadata = {
  title: "Posts",
  description: "Articles by K-T-Ng.",
  openGraph: { title: "Posts", description: "Articles by K-T-Ng." },
};

async function PostList({
  searchParams,
}: {
  searchParams: PageProps<"/posts">["searchParams"];
}) {
  const page = parsePageNumber((await searchParams).page);
  if (!isPageNumberAllowed(page)) {
    notFound();
  }
  const { items, totalPages } = await fetchPostPage(page);

  if (page > 0 && page >= totalPages) {
    notFound();
  }

  if (items.length === 0) {
    return (
      <EmptyState>No posts yet. The author is probably napping.</EmptyState>
    );
  }

  return (
    <>
      <ul className="mt-6 divide-y border-y">
        {items.map((post) => (
          <li key={post.slug}>
            <PostListItem post={post} />
          </li>
        ))}
      </ul>
      <Pagination page={page} totalPages={totalPages} basePath="/posts" />
    </>
  );
}

export default function PostsPage({ searchParams }: PageProps<"/posts">) {
  return (
    <section className="max-w-3xl">
      <p className="text-muted-foreground font-mono text-sm">~/posts</p>
      <h1 className="font-heading text-4xl font-extrabold tracking-tight md:text-5xl">
        Posts
      </h1>
      <Suspense fallback={<PostListSkeleton count={5} />}>
        <PostList searchParams={searchParams} />
      </Suspense>
    </section>
  );
}
