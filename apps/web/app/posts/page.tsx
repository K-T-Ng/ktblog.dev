import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DateLabel } from "@/components/date-label";
import { Pagination } from "@/components/pagination";
import { fetchPostPage } from "@/lib/api/posts";

export const metadata: Metadata = {
  title: "Posts",
  description: "Articles by K-T-Ng.",
  openGraph: { title: "Posts", description: "Articles by K-T-Ng." },
};

// Mirrors the `maximum` of the `page` query parameter in api/openapi.yaml,
// which openapi-typescript does not emit. Larger values are rejected by the API.
const MAX_PAGE_NUMBER = 100_000;

function parsePageNumber(raw: string | string[] | undefined): number {
  const page = Number(Array.isArray(raw) ? raw[0] : raw);
  return Number.isInteger(page) && page > 0 ? page : 0;
}

async function PostList({
  searchParams,
}: {
  searchParams: PageProps<"/posts">["searchParams"];
}) {
  const page = parsePageNumber((await searchParams).page);
  if (page > MAX_PAGE_NUMBER) {
    notFound();
  }
  const { items, totalPages } = await fetchPostPage(page);

  if (page > 0 && page >= totalPages) {
    notFound();
  }

  if (items.length === 0) {
    return <p className="text-muted-foreground mt-6">No posts yet.</p>;
  }

  return (
    <>
      <ul className="mt-6 space-y-8">
        {items.map((post) => (
          <li key={post.slug}>
            <article>
              <h2 className="text-xl font-semibold">
                <Link href={`/posts/${post.slug}`} className="hover:underline">
                  {post.title}
                </Link>
              </h2>
              <DateLabel isoDate={post.publishedAt} />
              <p className="mt-2">{post.summary}</p>
            </article>
          </li>
        ))}
      </ul>
      <Pagination page={page} totalPages={totalPages} basePath="/posts" />
    </>
  );
}

export default function PostsPage({ searchParams }: PageProps<"/posts">) {
  return (
    <section>
      <h1 className="text-3xl font-semibold tracking-tight">Posts</h1>
      <Suspense fallback={<p className="mt-6">Loading posts…</p>}>
        <PostList searchParams={searchParams} />
      </Suspense>
    </section>
  );
}
