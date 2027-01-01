import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LoginPanel } from "./login-panel";

const render = (props: Parameters<typeof LoginPanel>[0] = {}) =>
  renderToStaticMarkup(<LoginPanel {...props} />);

describe("LoginPanel", () => {
  it("shows the prompt, title, intro and privacy line", () => {
    const html = render();

    expect(html).toContain("~/login");
    expect(html).toMatch(/<h1[^>]*>Sign in<\/h1>/);
    expect(html).toContain(
      "Pick where you already have an account. You&#x27;ll come right back to where you were.",
    );
    expect(html).toContain(
      "We store your name, avatar and user id from GitHub or Google. Your name and avatar are public when you comment.",
    );
    expect(html).toMatch(/<a[^>]*href="\/privacy"[^>]*>Privacy<\/a>/);
  });

  it("links both providers with plain anchors and the safe return path", () => {
    const html = render({ next: "/posts?page=2" });

    expect(html).toContain(
      'href="/api/auth/login/github?next=%2Fposts%3Fpage%3D2"',
    );
    expect(html).toContain(
      'href="/api/auth/login/google?next=%2Fposts%3Fpage%3D2"',
    );
    expect(html).toContain('aria-label="Continue with GitHub"');
    expect(html).toContain('aria-label="Continue with Google"');
  });

  it("colours the whole row on hover and keyboard focus", () => {
    const html = render();
    expect(html).toContain("hover:text-primary");
    expect(html).toContain("focus-visible:text-primary");
  });

  it("replaces an unsafe return path with /", () => {
    expect(render({ next: "//evil.example" })).toContain(
      'href="/api/auth/login/github?next=%2F"',
    );
  });

  it("shows no alert without an error", () => {
    expect(render()).not.toContain('role="alert"');
  });

  it("shows the cancelled message", () => {
    const html = render({ error: "cancelled" });
    expect(html).toContain('role="alert"');
    expect(html).toContain("Sign-in was cancelled.");
  });

  it.each(["failed", "whatever"])(
    "shows the failed message for %s",
    (error) => {
      const html = render({ error });
      expect(html).toContain('role="alert"');
      expect(html).toContain("Sign-in failed. Please try again.");
    },
  );
});
