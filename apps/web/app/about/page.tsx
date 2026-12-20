import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "About",
  description: "About K-T-Ng and this blog.",
  openGraph: { title: "About", description: "About K-T-Ng and this blog." },
};

export default function AboutPage() {
  return (
    <section className="max-w-3xl">
      <h1 className="font-heading text-3xl font-extrabold tracking-tight">
        About
      </h1>
      <p className="mt-6">
        Hi, I&apos;m K-T-Ng, a backend engineer who writes about software and
        builds side projects. This blog is one of them.
      </p>
      <p className="mt-4">
        This is placeholder copy; the real content will come later.
      </p>
    </section>
  );
}
