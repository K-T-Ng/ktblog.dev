"use client";

import { useRef } from "react";

import { cn } from "@/lib/utils";

const FEEDBACK_MS = 1200;

export function ArticleBody({
  html,
  className,
}: {
  html: string;
  className?: string;
}) {
  const timers = useRef(new WeakMap<HTMLElement, number>());

  function showFeedback(button: HTMLElement, label: string) {
    button.dataset.label ??= button.textContent;
    button.textContent = label;
    window.clearTimeout(timers.current.get(button));
    timers.current.set(
      button,
      window.setTimeout(() => {
        button.textContent = button.dataset.label ?? "";
      }, FEEDBACK_MS),
    );
  }

  // One delegated listener serves every copy button inside the article.
  async function handleClick(event: React.MouseEvent<HTMLDivElement>) {
    const button = (event.target as HTMLElement).closest<HTMLElement>(
      "button[data-copy]",
    );
    const code = button?.closest(".code-window")?.querySelector("pre");
    if (!button || !code) return;

    // Line numbers are CSS counters, so the text content has none.
    try {
      await navigator.clipboard.writeText(code.textContent.replace(/\n$/, ""));
      showFeedback(button, "copied ✓");
    } catch {
      showFeedback(button, "copy failed");
    }
  }

  return (
    <div
      className={cn(
        "prose dark:prose-invert max-w-[70ch] min-w-0 lg:col-start-1 lg:row-start-1",
        className,
      )}
      onClick={handleClick}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
