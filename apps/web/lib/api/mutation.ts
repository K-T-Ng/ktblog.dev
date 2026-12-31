import type { Problem } from "./problem";
import { requestTimeout } from "./request-timeout";
import type { components } from "./schema";

const CSRF_COOKIE = "XSRF-TOKEN";
const CSRF_HEADER = "X-XSRF-TOKEN";
const CSRF_REJECTION_DETAIL = "Invalid CSRF token";

function readCsrfCookie(): string | null {
  const entry = document.cookie
    .split("; ")
    .find((part) => part.startsWith(`${CSRF_COOKIE}=`));
  return entry ? decodeURIComponent(entry.slice(CSRF_COOKIE.length + 1)) : null;
}

async function fetchCsrfToken(): Promise<string> {
  const response = await fetch("/api/auth/csrf", {
    credentials: "same-origin",
    signal: requestTimeout(),
  });
  if (!response.ok) {
    throw new Error(`GET /api/auth/csrf answered ${response.status}`);
  }
  const body: components["schemas"]["CsrfTokenResponse"] =
    await response.json();
  return body.token;
}

type MutationInit = {
  method: "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  headers?: Record<string, string>;
  /** Lets the request finish after the page is gone. */
  keepalive?: boolean;
};

function send(path: string, init: MutationInit, token: string) {
  const headers = new Headers(init.headers);
  headers.set(CSRF_HEADER, token);
  if (init.body !== undefined) headers.set("Content-Type", "application/json");
  return fetch(path, {
    method: init.method,
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    credentials: "same-origin",
    keepalive: init.keepalive,
    signal: requestTimeout(),
  });
}

async function isCsrfRejection(response: Response): Promise<boolean> {
  if (response.status !== 403) return false;
  try {
    const problem: Problem = await response.clone().json();
    return problem.detail === CSRF_REJECTION_DETAIL;
  } catch {
    return false;
  }
}

/** Browser call for a state-changing same-origin API request; adds the CSRF token and retries once when the API rejects it as a CSRF failure. */
export async function apiMutation(
  path: `/api/${string}`,
  init: MutationInit,
): Promise<Response> {
  const token = readCsrfCookie() ?? (await fetchCsrfToken());
  const response = await send(path, init, token);
  if (!(await isCsrfRejection(response))) return response;
  return send(path, init, await fetchCsrfToken());
}
