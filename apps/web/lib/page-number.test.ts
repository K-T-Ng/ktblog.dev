import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  isPageNumberAllowed,
  MAX_PAGE_NUMBER,
  parsePageNumber,
} from "./page-number";

describe("page number bound", () => {
  it("matches the page maximum declared in api/openapi.yaml", () => {
    const spec = readFileSync(
      new URL("../../../api/openapi.yaml", import.meta.url),
      "utf8",
    );
    const maximums = [...spec.matchAll(/name: page\b[\s\S]*?maximum: (\d+)/g)];

    expect(maximums.length).toBeGreaterThan(0);
    for (const [, maximum] of maximums) {
      expect(MAX_PAGE_NUMBER).toBe(Number(maximum));
    }
  });

  it("allows the maximum page and rejects the next one", () => {
    expect(isPageNumberAllowed(100_000)).toBe(true);
    expect(isPageNumberAllowed(100_001)).toBe(false);
    expect(isPageNumberAllowed(3_000_000_000)).toBe(false);
  });
});

describe("parsePageNumber", () => {
  it.each([
    ["3", 3],
    [["4", "5"], 4],
    ["3000000000", 3_000_000_000],
    [undefined, 0],
    ["abc", 0],
    ["-1", 0],
    ["1.5", 0],
  ])("parses %j as %j", (raw, expected) => {
    expect(parsePageNumber(raw)).toBe(expected);
  });
});
