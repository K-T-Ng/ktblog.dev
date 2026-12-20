"use client";

import { Button } from "../../components/ui/button";

export default function PostsError({ retry }: { retry: () => void }) {
  return (
    <section className="max-w-3xl py-8">
      <h1 className="font-heading text-3xl font-extrabold tracking-tight">
        Posts are temporarily unavailable
      </h1>
      <p role="alert" className="text-muted-foreground mt-4">
        Something went wrong while loading posts. Please try again in a moment.
      </p>
      <Button className="mt-6" onClick={() => retry()}>
        Try again
      </Button>
    </section>
  );
}
