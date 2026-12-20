import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DateLabel } from "@/components/date-label";
import { fetchPost } from "@/lib/api/posts";
import { renderMarkdown } from "@/lib/markdown";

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
  const bodyHtml = await renderMarkdown(post.body);

  return (
    <article>
      <h1 className="font-heading text-3xl font-extrabold tracking-tight">
        {post.title}
      </h1>
      <DateLabel isoDate={post.publishedAt} />
      <div
        className="prose dark:prose-invert mt-8 max-w-none"
        dangerouslySetInnerHTML={{ __html: bodyHtml }}
      />
    </article>
  );
}

export default function PostDetailPage({ params }: PageProps<"/posts/[slug]">) {
  return (
    <Suspense fallback={<p>Loading post…</p>}>
      <PostArticle params={params} />
    </Suspense>
  );
}
