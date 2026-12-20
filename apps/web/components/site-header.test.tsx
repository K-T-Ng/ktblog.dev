import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const pathname = vi.hoisted(() => ({ current: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => pathname.current }));

vi.mock("@/components/auth-slot", () => ({
  AuthSlot: () => <span>auth</span>,
  AuthSlotSkeleton: () => <span>skeleton</span>,
}));

import { SiteHeader } from "./site-header";

function render(path: string) {
  pathname.current = path;
  return renderToStaticMarkup(<SiteHeader />);
}

function currentLinks(html: string) {
  return [...html.matchAll(/<a [^>]*aria-current="page"[^>]*>([^<]*)</g)].map(
    (m) => m[1],
  );
}

describe("SiteHeader", () => {
  beforeEach(() => {
    pathname.current = "/";
  });

  it("links to the main sections inside a labelled navigation", () => {
    const html = render("/");

    expect(html).toContain('aria-label="Main"');
    for (const path of ["/", "/posts", "/projects", "/about"]) {
      expect(html).toContain(`href="${path}"`);
    }
  });

  it("shows a wordmark linking home with a decorative moon", () => {
    const html = render("/posts");

    expect(html).toMatch(/<a [^>]*href="\/"[^>]*>.*ktblog.*\.dev/);
    expect(html).toContain('aria-hidden="true"');
  });

  it("is sticky", () => {
    expect(render("/")).toContain("sticky top-0");
  });

  it("ends with a theme menu trigger followed by a reserved auth slot", () => {
    const html = render("/");

    expect(html.indexOf('aria-label="Theme"')).toBeGreaterThan(
      html.indexOf('aria-label="Main"'),
    );
    expect(html.indexOf('data-slot="auth"')).toBeGreaterThan(
      html.indexOf('aria-label="Theme"'),
    );
  });

  it.each([
    ["/", ["Home"]],
    ["/posts", ["Posts"]],
    ["/posts/hello-world", ["Posts"]],
    ["/projects", ["Projects"]],
    ["/about", ["About"]],
    ["/postsx", []],
    ["/login", []],
  ])("marks the active link for %s", (path, expected) => {
    expect(currentLinks(render(path))).toEqual(expected);
  });
});
