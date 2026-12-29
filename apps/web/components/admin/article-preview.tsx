"use client";

import { useEffect, useState } from "react";

import { ArticleBody } from "@/components/article-body";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { requestTimeout } from "@/lib/api/request-timeout";
import type { RenderedArticle } from "@/lib/markdown";

const RENDER_AFTER_MS = 400;

type Preview = Pick<RenderedArticle, "html" | "diagramErrors">;

/** Shows `markdown` as readers would get it, rendered by the web server. */
export function ArticlePreview({
  markdown,
  className,
}: {
  markdown: string;
  /** What the public page adds to the article, if anything. */
  className?: string;
}) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const blank = markdown.trim() === "";

  useEffect(() => {
    if (blank) return;
    const request = new AbortController();
    async function render() {
      try {
        const response = await fetch("/admin/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ markdown }),
          signal: AbortSignal.any([request.signal, requestTimeout()]),
        });
        if (response.status === 401) {
          setFailure("Sign in again to update the preview.");
          return;
        }
        if (response.status === 503) {
          setFailure("The preview is unavailable right now.");
          return;
        }
        if (!response.ok) {
          throw new Error(`POST /admin/preview answered ${response.status}`);
        }
        const next: Preview = await response.json();
        if (request.signal.aborted) return;
        setPreview(next);
        setFailure(null);
      } catch {
        if (!request.signal.aborted) {
          setFailure("Could not update the preview.");
        }
      }
    }
    const timer = setTimeout(render, RENDER_AFTER_MS);
    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [markdown, blank]);

  const errors = blank ? [] : (preview?.diagramErrors ?? []);

  return (
    <div className="min-w-0 space-y-3">
      {failure && !blank ? (
        <p role="alert" className="text-destructive text-sm">
          {failure}
        </p>
      ) : null}
      {errors.length > 0 ? (
        <Alert>
          <AlertTitle>
            {errors.length === 1 ? "1 diagram" : `${errors.length} diagrams`}{" "}
            cannot be drawn
          </AlertTitle>
          <AlertDescription>
            <ul>
              {errors.map(({ line, message }) => (
                <li key={line}>
                  Line {line}: {message}
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      ) : null}
      {blank || !preview ? (
        <p className="text-muted-foreground font-mono text-sm">
          The preview appears here while you type.
        </p>
      ) : (
        <ArticleBody html={preview.html} className={className} />
      )}
    </div>
  );
}
