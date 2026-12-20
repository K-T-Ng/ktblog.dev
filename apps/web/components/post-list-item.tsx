import Link from "next/link";
import { DateLabel } from "./date-label";

type PostListItemProps = {
  post: {
    slug: string;
    title: string;
    summary: string;
    publishedAt: string;
  };
  headingLevel?: 2 | 3;
};

export function PostListItem({ post, headingLevel = 2 }: PostListItemProps) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <article className="group py-6">
      <DateLabel isoDate={post.publishedAt} />
      <Heading className="font-heading group-hover:text-primary mt-1 text-xl font-bold transition-colors">
        <Link href={`/posts/${post.slug}`}>{post.title}</Link>
      </Heading>
      <p className="text-muted-foreground mt-2">{post.summary}</p>
    </article>
  );
}
