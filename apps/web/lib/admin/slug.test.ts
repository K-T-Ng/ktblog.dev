import { describe, expect, it } from "vitest";

import { slugFromTitle } from "./slug";

describe("slugFromTitle", () => {
  it.each([
    ["Edit locks with PostgreSQL", "edit-locks-with-postgresql"],
    ["  Two tabs, one post!  ", "two-tabs-one-post"],
    ["Crème brûlée", "creme-brulee"],
    ["ktblog 筆記", "ktblog"],
    ["筆記", ""],
    ["", ""],
  ])("turns %j into %j", (title, slug) => {
    expect(slugFromTitle(title)).toBe(slug);
  });

  it("stays within 200 characters and does not end in a hyphen", () => {
    expect(slugFromTitle(`${"a".repeat(199)} bc`)).toBe("a".repeat(199));
  });
});
