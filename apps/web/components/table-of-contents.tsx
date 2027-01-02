"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useState } from "react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { WindowFrame } from "@/components/window-frame";
import type { ArticleHeading } from "@/lib/markdown";
import { cn } from "@/lib/utils";

const TITLE = "on-this-page";
// A heading counts as "being read" while it is in the top third of the viewport.
const READING_ZONE = "0px 0px -66% 0px";

function useActiveHeading(ids: string[]) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const key = ids.join("\n");

  useEffect(() => {
    const order = key.split("\n");
    const elements = order
      .map((id) => document.getElementById(id))
      .filter((element) => element !== null);
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveId(entry.target.id);
          } else if (entry.boundingClientRect.top > 0) {
            // The active heading left the reading zone downwards: the reader
            // is back in the previous section. Initial notifications for
            // headings that were never active are ignored.
            setActiveId((current) =>
              current === entry.target.id
                ? (order[order.indexOf(entry.target.id) - 1] ?? null)
                : current,
            );
          }
        }
      },
      { rootMargin: READING_ZONE },
    );
    elements.forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [key]);

  return activeId;
}

function scrollToTop() {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
}

function TocList({
  headings,
  activeId,
}: {
  headings: ArticleHeading[];
  activeId: string | null;
}) {
  return (
    <nav aria-label="On this page" className="p-3 text-sm">
      <ul className="space-y-1">
        {headings.map(({ id, text, depth }) => {
          const active = id === activeId;
          return (
            <li key={id} data-depth={depth}>
              <a
                href={`#${id}`}
                aria-current={active ? "location" : undefined}
                className={cn(
                  "text-muted-foreground hover:text-foreground block border-l-2 border-transparent py-0.5 pl-3 transition-colors",
                  depth === 3 && "pl-6",
                  active && "border-primary text-primary",
                )}
              >
                {text}
              </a>
            </li>
          );
        })}
        <li>
          <a
            href="#comments"
            className="text-muted-foreground hover:text-foreground block border-l-2 border-transparent py-0.5 pl-3"
          >
            Comments
          </a>
        </li>
        <li>
          <button
            type="button"
            onClick={scrollToTop}
            className="text-muted-foreground hover:text-foreground block border-l-2 border-transparent py-0.5 pl-3 font-mono"
          >
            Top ↑
          </button>
        </li>
      </ul>
    </nav>
  );
}

export function TableOfContents({ headings }: { headings: ArticleHeading[] }) {
  const activeId = useActiveHeading(headings.map((heading) => heading.id));
  const list = <TocList headings={headings} activeId={activeId} />;

  return (
    <>
      <WindowFrame
        title={TITLE}
        className="sticky top-24 hidden max-h-[calc(100vh-8rem)] overflow-y-auto lg:block"
      >
        {list}
      </WindowFrame>
      <Collapsible className="border-border bg-card overflow-hidden rounded-[var(--radius)] border lg:hidden">
        <CollapsibleTrigger className="window-bar group w-full cursor-pointer">
          <span className="window-dots" aria-hidden="true">
            <span className="window-dot" />
            <span className="window-dot" />
            <span className="window-dot window-dot-active" />
          </span>
          <span className="window-label">{TITLE}</span>
          <ChevronDown
            aria-hidden="true"
            className="text-muted-foreground ml-auto size-4 transition-transform group-aria-expanded:rotate-180"
          />
        </CollapsibleTrigger>
        <CollapsibleContent>{list}</CollapsibleContent>
      </Collapsible>
    </>
  );
}
