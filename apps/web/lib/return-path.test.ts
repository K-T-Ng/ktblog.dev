import { describe, expect, it } from "vitest";
import { safeReturnPath } from "./return-path";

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
    ["/a\nb", "/"],
    ["/a:b", "/a:b"],
    ["/" + "a".repeat(2048), "/"],
    ["/" + "a".repeat(2047), "/" + "a".repeat(2047)],
  ])("maps %j to %j", (raw, expected) => {
    expect(safeReturnPath(raw)).toBe(expected);
  });
});
