import { afterEach, describe, expect, it, vi } from "vitest";
import { readServerEnv, requireEnv } from "./env";

describe("env", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns the value of a set variable", () => {
    vi.stubEnv("SOME_VARIABLE", "value");

    expect(requireEnv("SOME_VARIABLE")).toBe("value");
  });

  it("fails fast naming the missing variable", () => {
    vi.stubEnv("API_INTERNAL_URL", "");

    expect(() => readServerEnv()).toThrow("API_INTERNAL_URL");
  });
});
