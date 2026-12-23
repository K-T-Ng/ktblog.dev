import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  allowConsole,
  installConsoleGuard,
  takeUnexpectedConsoleCalls,
} from "./console-guard";

beforeEach(installConsoleGuard);
afterEach(() => vi.restoreAllMocks());

describe("console guard", () => {
  it("reports a console.error that the code under test swallows in its own try/catch", () => {
    try {
      console.error("logged inside a catch");
    } catch {
      // swallowed, like production code that logs and carries on
    }

    expect(takeUnexpectedConsoleCalls()).toEqual([
      "console.error: logged inside a catch",
    ]);
  });

  it("reports console.warn", () => {
    console.warn("careful");

    expect(takeUnexpectedConsoleCalls()).toEqual(["console.warn: careful"]);
  });

  it("ignores only messages the test allowed, and forgets the allowance afterwards", () => {
    allowConsole(/known noise/);
    console.error("known noise here");
    console.error("something else");

    expect(takeUnexpectedConsoleCalls()).toEqual([
      "console.error: something else",
    ]);

    console.error("known noise here");
    expect(takeUnexpectedConsoleCalls()).toHaveLength(1);
  });
});
