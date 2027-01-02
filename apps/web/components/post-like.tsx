import { LikeButton } from "@/components/like-button";
import { fetchEngagement } from "@/lib/api/engagement";

/** The like button after an article, in the state this reader left it. */
export async function PostLike({ slug }: { slug: string }) {
  const engagement = await fetchEngagement(slug);
  if (!engagement) return null;

  return (
    <div className="mt-10 flex max-w-[70ch] flex-wrap items-center gap-4 border-t pt-6">
      <LikeButton
        slug={slug}
        liked={engagement.liked}
        likeCount={engagement.likeCount}
        // The contract has no other value for a signed-out reader yet.
        signedIn={engagement.commenting !== "sign_in_required"}
        banned={engagement.commenting === "banned"}
      />
      <span className="text-muted-foreground text-sm">Was this useful?</span>
    </div>
  );
}
