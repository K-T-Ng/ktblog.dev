import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";

// Any console.error / console.warn (React, Base UI, ...) fails the test, so
// runtime warnings never reach the browser console unnoticed.
beforeEach(() => {
  for (const method of ["error", "warn"] as const) {
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      throw new Error(
        `console.${method} called: ${args.map(String).join(" ")}`,
      );
    });
  }
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
