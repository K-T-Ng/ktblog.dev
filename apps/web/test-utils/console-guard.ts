import { vi } from "vitest";

type Call = { method: "error" | "warn"; message: string };

let calls: Call[] = [];
let allowed: RegExp[] = [];

/** Records every console.error / console.warn so a test can fail on them afterwards, even when the code under test swallows exceptions. */
export function installConsoleGuard() {
  calls = [];
  allowed = [];
  for (const method of ["error", "warn"] as const) {
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      calls.push({ method, message: args.map(String).join(" ") });
    });
  }
}

/** Declares a known, third-party message the current test may print. Cleared after the test. */
export function allowConsole(pattern: RegExp) {
  allowed.push(pattern);
}

/** Returns the recorded calls that no allowance covers, and resets the guard. */
export function takeUnexpectedConsoleCalls(): string[] {
  const unexpected = calls
    .filter(({ message }) => !allowed.some((pattern) => pattern.test(message)))
    .map(({ method, message }) => `console.${method}: ${message}`);
  calls = [];
  allowed = [];
  return unexpected;
}
