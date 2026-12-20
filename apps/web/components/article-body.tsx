"use client";

import { useRef } from "react";

const COPIED_LABEL_MS = 1200;

export function ArticleBody({ html }: { html: string }) {
  const timers = useRef(new WeakMap<HTMLElement, number>());

  // One delegated listener serves every copy button inside the article.
  function handleClick(event: React.MouseEvent<HTMLDivElement>) {
    const button = (event.target as HTMLElement).closest<HTMLElement>(
      "button[data-copy]",
    );
    const code = button?.closest(".code-window")?.querySelector("pre");
    if (!button || !code) return;

    // Line numbers are CSS counters, so the text content has none.
    void navigator.clipboard.writeText(code.textContent.replace(/\n$/, ""));
    button.textContent = "copied ✓";
    window.clearTimeout(timers.current.get(button));
    timers.current.set(
      button,
      window.setTimeout(() => {
        button.textContent = "copy";
      }, COPIED_LABEL_MS),
    );
  }

  return (
    <div
      className="prose dark:prose-invert mt-8 max-w-[70ch]"
      onClick={handleClick}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
