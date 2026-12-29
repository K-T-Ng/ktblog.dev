/** How long the browser waits for an answer before the request has failed. */
const REQUEST_TIMEOUT_MS = 15_000;

/** A `fetch` signal; it also bounds the reading of the answer's body. */
export const requestTimeout = () => AbortSignal.timeout(REQUEST_TIMEOUT_MS);

/** For a call that takes no signal, such as a server action. */
export function withinTimeout<Result>(call: Promise<Result>): Promise<Result> {
  const signal = requestTimeout();
  const timedOut = new Promise<never>((_, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason));
  });
  return Promise.race([call, timedOut]);
}
