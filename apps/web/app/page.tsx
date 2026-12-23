import type { Metadata } from "next";
import { Suspense } from "react";
import { FeaturedProjects, LatestPosts } from "@/components/home-sections";
import { IntroBand } from "@/components/intro-band";
import { PostListSkeleton } from "@/components/post-list-skeleton";
import { ProjectGridSkeleton } from "@/components/project-grid-skeleton";

export const metadata: Metadata = {
  title: { absolute: "ktblog.dev" },
};

export default function HomePage() {
  return (
    <>
      <IntroBand />
      <Suspense fallback={<PostListSkeleton count={3} />}>
        <LatestPosts />
      </Suspense>
      <Suspense fallback={<ProjectGridSkeleton count={2} />}>
        <FeaturedProjects />
      </Suspense>
    </>
  );
}
