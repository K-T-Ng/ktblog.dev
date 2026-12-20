import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ path: "/posts/a b", search: "page=2" }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.path,
  useSearchParams: () => new URLSearchParams(nav.search),
}));

import { SignInLink } from "./sign-in-link";

describe("SignInLink", () => {
  beforeEach(() => {
    nav.path = "/posts/a b";
    nav.search = "page=2";
  });

  it("links to /login with the current path and query as next", () => {
    const html = renderToStaticMarkup(<SignInLink />);

    expect(html).toContain("Sign in");
    expect(html).toContain(
      `href="/login?next=${encodeURIComponent("/posts/a b?page=2")}"`,
    );
  });

  it("omits the question mark without a query", () => {
    nav.path = "/about";
    nav.search = "";

    expect(renderToStaticMarkup(<SignInLink />)).toContain(
      'href="/login?next=%2Fabout"',
    );
  });

  it("renders a plain anchor, not a button", () => {
    const html = renderToStaticMarkup(<SignInLink />);

    expect(html).toMatch(/^<a /);
    expect(html).not.toContain("role=");
    expect(html).not.toContain("<button");
  });
});
