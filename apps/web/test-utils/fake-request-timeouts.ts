import { vi } from "vitest";

/** Lets fake timers drive `AbortSignal.timeout`, which they do not reach. */
export function useFakeRequestTimeouts() {
  vi.spyOn(AbortSignal, "timeout").mockImplementation((ms) => {
    const controller = new AbortController();
    setTimeout(
      () => controller.abort(new DOMException("Timed out", "TimeoutError")),
      ms,
    );
    return controller.signal;
  });
}
