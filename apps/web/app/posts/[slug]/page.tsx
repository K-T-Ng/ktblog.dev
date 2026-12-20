import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArticleBody } from "@/components/article-body";
import { ArticleSkeleton } from "@/components/article-skeleton";
import { fetchPost } from "@/lib/api/posts";
import { renderArticle } from "@/lib/markdown";

export async function generateMetadata({
  params,
}: PageProps<"/posts/[slug]">): Promise<Metadata> {
  const post = await fetchPost((await params).slug);
  if (!post) {
    return {};
  }
  return {
    title: post.title,
    description: post.summary,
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
}: {
  params: PageProps<"/posts/[slug]">["params"];
}) {
  const post = await fetchPost((await params).slug);
  if (!post) {
    notFound();
  }
  const { html, readingMinutes } = await renderArticle(post.body);
  const published = new Date(post.publishedAt).toISOString().slice(0, 10);

  return (
    // The layout column is max-w-3xl; break out to max-w-6xl, centred on it.
    <article className="relative left-1/2 w-[min(72rem,100vw-2rem)] -translate-x-1/2">
      <p className="text-muted-foreground font-mono text-sm">
        <time dateTime={post.publishedAt}>{published}</time> · {readingMinutes}{" "}
        min read
      </p>
      <h1 className="font-heading mt-2 max-w-[70ch] text-3xl font-extrabold tracking-tight">
        {post.title}
      </h1>
      <ArticleBody html={html} />
    </article>
  );
}

export default function PostDetailPage({ params }: PageProps<"/posts/[slug]">) {
  return (
    <Suspense fallback={<ArticleSkeleton />}>
      <PostArticle params={params} />
    </Suspense>
  );
}
