import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArticleBody } from "@/components/article-body";
import { CommentSection } from "@/components/comments/comment-section";
import { PostEngagement } from "@/components/post-engagement";
import { PostLike } from "@/components/post-like";
import { PostMeta } from "@/components/post-meta";
import { ArticleSkeleton } from "@/components/article-skeleton";
import { TableOfContents } from "@/components/table-of-contents";
import { fetchPost } from "@/lib/api/posts";
import { renderCachedArticle } from "@/lib/render-cached-article";

export async function generateMetadata({
  params,
}: PageProps<"/posts/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const post = await fetchPost(slug);
  if (!post) {
    return {};
  }
  return {
    title: post.title,
    description: post.summary,
    // `?through=` only chooses how many comments show.
    alternates: { canonical: `/posts/${slug}` },
    openGraph: {
      type: "article",
      title: post.title,
      description: post.summary,
      publishedTime: post.publishedAt,
    },
  };
}

async function PostArticle({
  params,
  searchParams,
}: Pick<PageProps<"/posts/[slug]">, "params" | "searchParams">) {
  const { slug } = await params;
  const post = await fetchPost(slug);
  if (!post) {
    notFound();
  }
  const { html, headings, readingMinutes } = await renderCachedArticle(
    post.body,
  );

  return (
    <article>
      <PostMeta
        publishedAt={post.publishedAt}
        updatedAt={post.updatedAt}
        readingMinutes={readingMinutes}
      >
        {/* Per reader, so they stream in after the cached article. */}
        <Suspense>
          <PostEngagement slug={slug} />
        </Suspense>
      </PostMeta>
      <h1 className="font-heading mt-2 max-w-[70ch] text-4xl leading-[1.05] font-extrabold tracking-tight sm:text-5xl">
        {post.title}
      </h1>
      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_15rem] lg:gap-10">
        <aside className="lg:col-start-2 lg:row-start-1">
          <TableOfContents headings={headings} />
        </aside>
        <div className="min-w-0 lg:col-start-1 lg:row-start-1">
          <ArticleBody html={html} />
          <Suspense>
            <PostLike slug={slug} />
          </Suspense>
          <CommentSection slug={slug} searchParams={searchParams} />
        </div>
      </div>
    </article>
  );
}

export default function PostDetailPage({
  params,
  searchParams,
}: PageProps<"/posts/[slug]">) {
  return (
    <Suspense fallback={<ArticleSkeleton />}>
      <PostArticle params={params} searchParams={searchParams} />
    </Suspense>
  );
}
