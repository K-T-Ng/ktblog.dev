import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, expect, vi } from "vitest";

import {
  installConsoleGuard,
  takeUnexpectedConsoleCalls,
} from "./test-utils/console-guard";

// jsdom lays nothing out and leaves this out; CodeMirror measures with it.
Range.prototype.getClientRects ??= () => [] as unknown as DOMRectList;

// Any console.error / console.warn (React, Base UI, ...) fails the test, so
// runtime warnings never reach the browser console unnoticed. Calls are
// recorded and asserted afterwards, so code that logs inside its own
// try/catch cannot hide them.
beforeEach(installConsoleGuard);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  const unexpected = takeUnexpectedConsoleCalls();
  vi.restoreAllMocks();
  expect(unexpected).toEqual([]);
});
