import { readServerEnv } from "./lib/env";

// Next.js keeps serving after a failed instrumentation hook, so exit explicitly
// to make a misconfigured deployment crash at startup instead of on first request.
export function assertServerEnv() {
  try {
    readServerEnv();
  } catch (error) {
    console.error(error);
    process.exit(1);
  }
}
