"use client";

import { Heart } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { apiMutation } from "@/lib/api/mutation";
import { problemCode } from "@/lib/api/problem";
import { cn } from "@/lib/utils";

const FAILED = "Could not save your like. Please try again.";

export function LikeButton({
  slug,
  liked,
  likeCount,
  signedIn,
  banned = false,
}: {
  slug: string;
  liked: boolean;
  likeCount: number;
  signedIn: boolean;
  banned?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [failure, setFailure] = useState<string | null>(null);
  // Shows the reader's choice while the request runs, then falls back to the
  // server's values: the new ones after a refresh, the old ones after a failure.
  const [shown, showLiked] = useOptimistic(
    { liked, likeCount },
    (current, next: boolean) => ({
      liked: next,
      likeCount: current.likeCount + (next ? 1 : -1),
    }),
  );
  const signIn = `/login?next=${encodeURIComponent(`/posts/${slug}`)}`;
  const total = `${shown.likeCount} ${shown.likeCount === 1 ? "like" : "likes"}`;

  if (!signedIn) {
    return (
      <Link
        href={signIn}
        aria-label={`Sign in to like this post, ${total}`}
        className={buttonVariants({ variant: "outline", size: "lg" })}
      >
        <Heart aria-hidden="true" />
        Like · {shown.likeCount}
      </Link>
    );
  }

  function toggle() {
    if (pending) return;
    setFailure(null);
    startTransition(async () => {
      const next = !shown.liked;
      showLiked(next);
      try {
        const response = await apiMutation(
          `/api/posts/${encodeURIComponent(slug)}/like`,
          { method: next ? "PUT" : "DELETE" },
        );
        if (response.status === 401) router.push(signIn);
        else if (response.ok) router.refresh();
        else if ((await problemCode(response)) === "user_banned") {
          setFailure("You can't comment on this site.");
          // The new page has the button disabled.
          router.refresh();
        } else setFailure(FAILED);
      } catch {
        setFailure(FAILED);
      }
    });
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button
        variant="outline"
        size="lg"
        disabled={banned}
        aria-pressed={shown.liked}
        aria-label={`Like this post, ${total}`}
        className={cn(shown.liked && "text-primary hover:text-primary")}
        onClick={toggle}
      >
        <Heart
          aria-hidden="true"
          className={cn(shown.liked && "fill-current")}
        />
        {shown.liked ? "Liked" : "Like"} · {shown.likeCount}
      </Button>
      {failure ? (
        <span role="alert" className="text-destructive text-sm">
          {failure}
        </span>
      ) : null}
    </span>
  );
}
