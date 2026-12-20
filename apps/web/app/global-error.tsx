"use client";

import { Button } from "../components/ui/button";
import "./globals.css";

export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang="en">
      <body className="flex min-h-full flex-col">
        <title>Something went wrong | ktblog.dev</title>
        <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
          <h1 className="font-heading text-3xl font-extrabold tracking-tight">
            Something went wrong
          </h1>
          <p role="alert" className="text-muted-foreground mt-4">
            The site is temporarily unavailable. Please try again.
          </p>
          <Button className="mt-6" onClick={() => retry()}>
            Try again
          </Button>
        </main>
      </body>
    </html>
  );
}
