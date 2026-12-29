"use client";

import { useRef } from "react";

import {
  COPY_FAILED_LABEL,
  copyLabel,
  type CopyResult,
  createCopier,
} from "@/lib/copy-feedback";
import { cn } from "@/lib/utils";

// The buttons come from the article's HTML, so their feedback is written into the
// DOM instead of being rendered.
function copierFor(button: HTMLElement) {
  let alert: HTMLElement | null = null;
  return createCopier((result: CopyResult) => {
    button.textContent = copyLabel(result);
    alert?.remove();
    alert = null;
    if (result !== "failed") return;
    alert = document.createElement("span");
    alert.role = "alert";
    alert.className = "text-destructive text-sm";
    alert.textContent = COPY_FAILED_LABEL;
    // The button is pushed to the end of the bar; an alert after it would move it.
    button.before(alert);
  });
}

export function ArticleBody({
  html,
  className,
}: {
  html: string;
  className?: string;
}) {
  const copiers = useRef(
    new WeakMap<HTMLElement, ReturnType<typeof createCopier>>(),
  );

  // One delegated listener serves every copy button inside the article.
  function handleClick(event: React.MouseEvent<HTMLDivElement>) {
    const button = (event.target as HTMLElement).closest<HTMLElement>(
      "button[data-copy]",
    );
    const code = button?.closest(".code-window")?.querySelector("pre");
    if (!button || !code) return;

    const copier = copiers.current.get(button) ?? copierFor(button);
    copiers.current.set(button, copier);
    // Line numbers are CSS counters, so the text content has none.
    void copier.copy(code.textContent.replace(/\n$/, ""));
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
