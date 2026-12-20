import type { Metadata } from "next";
import { GithubIcon, InstagramIcon } from "@/components/brand-icons";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { WindowFrame } from "@/components/window-frame";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "About",
  description: "About K-T-Ng and this blog.",
  openGraph: { title: "About", description: "About K-T-Ng and this blog." },
};

const STACK = [
  { name: "backend", items: ["Kotlin", "Spring Boot", "PostgreSQL"] },
  { name: "frontend", items: ["Next.js", "TypeScript", "Tailwind CSS"] },
  { name: "ops", items: ["OpenTelemetry", "Docker", "Caddy"] },
] as const;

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
      <p className="mt-6">
        Hi, I&apos;m K-T-Ng, a backend engineer who writes about software and
        builds side projects. This blog is one of them.
      </p>
      <p className="mt-4">
        This is placeholder copy; the real content will come later.
      </p>
      <WindowFrame title="stack.txt" className="mt-8">
        <dl className="grid gap-x-6 gap-y-3 p-4 sm:grid-cols-[auto_1fr]">
          {STACK.map(({ name, items }) => (
            <div key={name} className="contents">
              <dt className="text-muted-foreground font-mono text-sm">
                {name}
              </dt>
              <dd className="flex flex-wrap gap-2">
                {items.map((item) => (
                  <Badge key={item} variant="secondary">
                    {item}
                  </Badge>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      </WindowFrame>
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
