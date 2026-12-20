import { Moon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "Not found" };

export default function NotFound() {
  return (
    <section className="flex flex-col items-center py-16 text-center">
      <Moon className="text-primary size-16" aria-hidden="true" />
      <p className="text-muted-foreground mt-6 font-mono text-sm">404 · zzz</p>
      <h1 className="font-heading mt-2 text-4xl font-extrabold tracking-tight sm:text-5xl">
        This page is still asleep.
      </h1>
      <p className="text-muted-foreground mt-4 max-w-md">
        It either never existed or it moved while nobody was watching.
      </p>
      <Link href="/" className={buttonVariants({ className: "mt-8" })}>
        Take me home
      </Link>
    </section>
  );
}
