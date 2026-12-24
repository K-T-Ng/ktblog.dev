"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ArticlePreview } from "./article-preview";
import { MarkdownEditor } from "./markdown-editor";

const TABS = { write: "Write", preview: "Preview" };

type Tab = keyof typeof TABS;

/**
 * A Markdown editor with its preview: side by side from 1024px, as two tabs
 * below that.
 */
export function MarkdownField({
  error,
  ...props
}: Omit<React.ComponentProps<typeof MarkdownEditor>, "errorId"> & {
  error?: string;
}) {
  const [tab, setTab] = useState<Tab>("write");
  const [seen, setSeen] = useState(error);
  // A refused text is shown, also when the preview was open.
  if (error !== seen) {
    setSeen(error);
    if (error) setTab("write");
  }
  const errorId = error ? `${props.id}-error` : undefined;
  const panel = (of: Tab) => ({
    "data-panel": of,
    className: cn("min-w-0", tab !== of && "max-lg:hidden"),
  });

  return (
    <div className="mt-6">
      <div className="bg-muted mb-3 inline-flex rounded-lg p-1 lg:hidden">
        {(Object.keys(TABS) as Tab[]).map((name) => (
          <Button
            key={name}
            variant={tab === name ? "outline" : "ghost"}
            size="sm"
            aria-pressed={tab === name}
            onClick={() => setTab(name)}
          >
            {TABS[name]}
          </Button>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div {...panel("write")}>
          <MarkdownEditor {...props} errorId={errorId} />
          {error ? (
            <p id={errorId} className="text-destructive mt-1 text-sm">
              {error}
            </p>
          ) : null}
        </div>
        <div {...panel("preview")}>
          <ArticlePreview markdown={props.value} />
        </div>
      </div>
    </div>
  );
}
