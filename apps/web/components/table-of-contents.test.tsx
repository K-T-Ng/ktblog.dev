import { act, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TableOfContents } from "./table-of-contents";

const headings = [
  { id: "intro", text: "Intro", depth: 2 as const },
  { id: "details", text: "Details", depth: 3 as const },
  { id: "wrap-up", text: "Wrap up", depth: 2 as const },
];

describe("TableOfContents", () => {
  it("lists every heading in order, then Top", () => {
    const html = renderToStaticMarkup(<TableOfContents headings={headings} />);

    const positions = [
      "#intro",
      "#details",
      "#wrap-up",
      "#comments",
      "Top ↑",
    ].map((s) => html.indexOf(s));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });

  it("indents h3 entries only", () => {
    const html = renderToStaticMarkup(<TableOfContents headings={headings} />);

    expect(html).toContain('data-depth="3"');
    expect(html.match(/data-depth="2"/g)).toHaveLength(2);
  });

  it("labels the navigation", () => {
    const html = renderToStaticMarkup(<TableOfContents headings={headings} />);

    expect(html).toContain('aria-label="On this page"');
  });

  it("shows only Comments and Top when the post has no h2 or h3", () => {
    const html = renderToStaticMarkup(<TableOfContents headings={[]} />);

    expect(html).toContain("Top ↑");
    expect(html.match(/href="#[^"]*"/g)).toEqual(['href="#comments"']);
  });
});

describe("TableOfContents scroll-spy", () => {
  type Callback = IntersectionObserverCallback;
  let callbacks: Callback[];

  beforeEach(() => {
    callbacks = [];
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(callback: Callback) {
          callbacks.push(callback);
        }
        observe() {}
        disconnect() {}
      },
    );
    for (const { id } of headings) {
      const element = document.createElement("h2");
      element.id = id;
      document.body.append(element);
    }
  });

  afterEach(() => {
    document.body.innerHTML = "";
    vi.unstubAllGlobals();
  });

  function notify(id: string, isIntersecting: boolean, top: number) {
    const target = document.getElementById(id)!;
    act(() => {
      for (const callback of callbacks) {
        callback(
          [
            {
              target,
              isIntersecting,
              boundingClientRect: { top } as DOMRectReadOnly,
            } as unknown as IntersectionObserverEntry,
          ],
          {} as IntersectionObserver,
        );
      }
    });
  }

  function current() {
    return screen
      .getAllByRole("link", { current: "location" })
      .map((link) => link.textContent);
  }

  it("highlights the heading being read and follows the reader up and down", () => {
    render(<TableOfContents headings={headings} />);
    expect(screen.queryAllByRole("link", { current: "location" })).toEqual([]);

    notify("intro", true, 10);
    expect(new Set(current())).toEqual(new Set(["Intro"]));

    notify("details", true, 10);
    expect(new Set(current())).toEqual(new Set(["Details"]));

    // Scrolling back up: Details leaves the reading zone downwards.
    notify("details", false, 500);
    expect(new Set(current())).toEqual(new Set(["Intro"]));
  });
});
