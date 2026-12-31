/** How long the browser waits for an answer before the request has failed. */
const REQUEST_TIMEOUT_MS = 15_000;

/** A `fetch` signal; it also bounds the reading of the answer's body. */
export const requestTimeout = () => AbortSignal.timeout(REQUEST_TIMEOUT_MS);
