"use client";

import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { WindowFrame } from "@/components/window-frame";

export default function PostsError({ retry }: { retry: () => void }) {
  return (
    <WindowFrame title="error" className="mx-auto my-8 max-w-xl">
      <div className="p-6">
        <h1 className="font-heading text-2xl font-extrabold tracking-tight">
          Posts are temporarily unavailable
        </h1>
        <p role="alert" className="text-muted-foreground mt-3">
          Something went wrong while loading posts. Please try again in a
          moment.
        </p>
        <div className="mt-6 flex gap-3">
          <Button onClick={() => retry()}>Try again</Button>
          <Link href="/" className={buttonVariants({ variant: "outline" })}>
            Home
          </Link>
        </div>
      </div>
    </WindowFrame>
  );
}
