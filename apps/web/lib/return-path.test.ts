import { describe, expect, it } from "vitest";
import { safeReturnPath } from "./return-path";

// Shared with ReturnPathTest.kt in apps/api, which validates the same return path
// server-side; keep the two in sync. ReturnPathTest.kt does not yet have these
// cases (PWEB-70): /login/x, /loginx/y, /api/, /apix, /a\u0085b.
describe("safeReturnPath", () => {
  it.each([
    ["/posts/hello-world", "/posts/hello-world"],
    ["/posts?page=2", "/posts?page=2"],
    [undefined, "/"],
    [null, "/"],
    ["", "/"],
    ["//evil.example", "/"],
    ["/\\evil.example", "/"],
    ["https://evil.example", "/"],
    ["posts", "/"],
    ["/api/auth/me", "/"],
    ["/login?next=/x", "/"],
    ["/login", "/"],
    ["/login/x", "/"],
    ["/login#x", "/"],
    ["/loginx", "/loginx"],
    ["/loginx/y", "/loginx/y"],
    ["/api", "/"],
    ["/api/", "/"],
    ["/apix", "/apix"],
    ["/a\u0085b", "/"],
    ["/a\nb", "/"],
    ["/a\u0000b", "/"],
    ["/a:b", "/a:b"],
    ["/" + "a".repeat(2048), "/"],
    ["/" + "a".repeat(2047), "/" + "a".repeat(2047)],
  ])("maps %j to %j", (raw, expected) => {
    expect(safeReturnPath(raw)).toBe(expected);
  });
});
