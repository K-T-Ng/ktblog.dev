import { describe, expect, it } from "vitest";
import { problemCode, type ProblemCode } from "./problem";

describe("problemCode", () => {
  it("reads the code of a problem and leaves the body readable", async () => {
    const response = Response.json({ code: "slug_taken" }, { status: 409 });

    expect(await problemCode(response)).toBe("slug_taken");
    expect(response.bodyUsed).toBe(false);
  });

  it.each([
    ["a success", Response.json({ code: "slug_taken" })],
    ["a problem without a code", Response.json({}, { status: 500 })],
    ["a null code", Response.json({ code: null }, { status: 500 })],
    ["a body that is not JSON", new Response("Bad gateway", { status: 502 })],
  ])("answers undefined for %s", async (_, response) => {
    expect(await problemCode(response)).toBeUndefined();
  });

  it("does not let callers compare with a code the contract lacks", () => {
    const code = "slug_taken" as ProblemCode;

    // @ts-expect-error the contract does not list this code
    expect(code === "slug_take").toBe(false);
  });
});
