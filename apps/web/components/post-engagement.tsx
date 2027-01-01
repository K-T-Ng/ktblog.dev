import { Heart, MessageSquare } from "lucide-react";
import { fetchEngagement } from "@/lib/api/engagement";

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

/** The counts at the end of a post's meta line. */
export async function PostEngagement({ slug }: { slug: string }) {
  const engagement = await fetchEngagement(slug);
  if (!engagement) return null;

  return (
    <>
      {" · "}
      <span>
        <Heart aria-hidden="true" className="mr-1 inline size-3" />
        {count(engagement.likeCount, "like")}
      </span>
      {" · "}
      <a href="#comments" className="hover:text-primary">
        <MessageSquare aria-hidden="true" className="mr-1 inline size-3" />
        {count(engagement.commentCount, "comment")}
      </a>
    </>
  );
}
