import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { introductionClassName } from "@/components/about-introduction";
import { AboutSkeleton } from "@/components/about-skeleton";
import { ArticleBody } from "@/components/article-body";
import { GithubIcon, InstagramIcon } from "@/components/brand-icons";
import { StackWindow } from "@/components/stack-window";
import { buttonVariants } from "@/components/ui/button";
import { fetchAbout } from "@/lib/api/about";
import { renderCachedArticle } from "@/lib/render-cached-article";
import { site } from "@/lib/site";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "About",
  description: "About K-T-Ng and this blog.",
  openGraph: { title: "About", description: "About K-T-Ng and this blog." },
};

async function AboutContent() {
  await connection();
  const { introduction, stack } = await fetchAbout();
  const { html } = await renderCachedArticle(introduction);

  return (
    <>
      <ArticleBody html={html} className={cn("mt-6", introductionClassName)} />
      <StackWindow stack={stack} />
    </>
  );
}

const LINKS = [
  { label: "GitHub", href: site.social.github, Icon: GithubIcon },
  { label: "Instagram", href: site.social.instagram, Icon: InstagramIcon },
] as const;

export default function AboutPage() {
  return (
    <section className="max-w-3xl">
      <p className="text-muted-foreground font-mono text-sm">~/about</p>
      <h1 className="font-heading text-4xl font-extrabold tracking-tight sm:text-5xl">
        About
      </h1>
      <Suspense fallback={<AboutSkeleton />}>
        <AboutContent />
      </Suspense>
      <h2 className="font-heading mt-10 text-2xl font-bold tracking-tight">
        Say hi
      </h2>
      <ul className="mt-4 flex flex-wrap gap-3">
        {LINKS.map(({ label, href, Icon }) => (
          <li key={label}>
            <a href={href} className={buttonVariants({ variant: "outline" })}>
              <Icon />
              {label}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
