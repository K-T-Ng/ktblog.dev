"use client";

import { Button } from "@/components/ui/button";

export function AdminListError({
  title,
  retry,
}: {
  title: string;
  retry: () => void;
}) {
  return (
    <div className="mx-auto max-w-xl py-8 text-center">
      <h1 className="font-heading text-2xl font-extrabold tracking-tight">
        {title}
      </h1>
      <p role="alert" className="text-muted-foreground mt-3">
        The server did not answer as expected. Please try again.
      </p>
      <Button className="mt-6" onClick={() => retry()}>
        Try again
      </Button>
    </div>
  );
}
