import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { ArticleBody } from "@/components/article-body";
import { DateLabel } from "@/components/date-label";
import { ArticleSkeleton } from "@/components/article-skeleton";
import { TableOfContents } from "@/components/table-of-contents";
import { fetchPost, POST_REVALIDATE_SECONDS } from "@/lib/api/posts";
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

// Shiki calls Date.now(), which Next rejects during prerender outside a cache scope.
async function renderCachedArticle(body: string) {
  "use cache";
  cacheLife({ revalidate: POST_REVALIDATE_SECONDS });
  return renderArticle(body);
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
  const { html, headings, readingMinutes } = await renderCachedArticle(
    post.body,
  );

  return (
    <article>
      <p className="text-muted-foreground font-mono text-sm">
        <DateLabel isoDate={post.publishedAt} /> · {readingMinutes} min read
      </p>
      <h1 className="font-heading mt-2 max-w-[70ch] text-4xl leading-[1.05] font-extrabold tracking-tight sm:text-5xl">
        {post.title}
      </h1>
      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_15rem] lg:gap-10">
        <aside className="lg:col-start-2 lg:row-start-1">
          <TableOfContents headings={headings} />
        </aside>
        <ArticleBody html={html} />
      </div>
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
