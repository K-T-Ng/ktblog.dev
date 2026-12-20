"use client";

import { Button, buttonVariants } from "../components/ui/button";
import { WindowFrame } from "../components/window-frame";
import "./globals.css";

const SYSTEM_FONTS =
  'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang="en" className="scheme-system">
      <body
        className="flex min-h-full flex-col"
        style={{ fontFamily: SYSTEM_FONTS }}
      >
        <title>Something went wrong | ktblog.dev</title>
        <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-4 py-8">
          <WindowFrame title="error">
            <div className="p-6">
              <h1
                className="text-2xl font-extrabold tracking-tight"
                style={{ fontFamily: SYSTEM_FONTS }}
              >
                Something went wrong
              </h1>
              <p role="alert" className="text-muted-foreground mt-3">
                The site is temporarily unavailable. Please try again.
              </p>
              <div className="mt-6 flex gap-3">
                <Button onClick={() => retry()}>Try again</Button>
                {/* A plain link: the app shell is not available to route with */}
                {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
                <a href="/" className={buttonVariants({ variant: "outline" })}>
                  Home
                </a>
              </div>
            </div>
          </WindowFrame>
        </main>
      </body>
    </html>
  );
}
