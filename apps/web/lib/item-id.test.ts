import { describe, expect, it } from "vitest";
import { parseItemId } from "./item-id";

describe("parseItemId", () => {
  it("reads a numeric id", () => {
    expect(parseItemId("42")).toBe(42);
  });

  it.each(["abc", "-1", "1.5", "1e3", "", "99999999999999999999"])(
    "rejects %j",
    (raw) => {
      expect(parseItemId(raw)).toBeNull();
    },
  );
});
