import type { components } from "./schema";

const CSRF_COOKIE = "XSRF-TOKEN";
const CSRF_HEADER = "X-XSRF-TOKEN";

function readCsrfCookie(): string | null {
  const entry = document.cookie
    .split("; ")
    .find((part) => part.startsWith(`${CSRF_COOKIE}=`));
  return entry ? decodeURIComponent(entry.slice(CSRF_COOKIE.length + 1)) : null;
}

async function fetchCsrfToken(): Promise<string> {
  const response = await fetch("/api/auth/csrf", {
    credentials: "same-origin",
  });
  if (!response.ok) {
    throw new Error(`GET /api/auth/csrf answered ${response.status}`);
  }
  const body =
    (await response.json()) as components["schemas"]["CsrfTokenResponse"];
  return body.token;
}

function send(path: string, init: RequestInit, token: string) {
  const headers = new Headers(init.headers);
  headers.set(CSRF_HEADER, token);
  return fetch(path, { ...init, headers, credentials: "same-origin" });
}

/** Browser call for a state-changing same-origin API request; adds the CSRF token and retries once on a CSRF 403. */
export async function apiMutation(
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const token = readCsrfCookie() ?? (await fetchCsrfToken());
  const response = await send(path, init, token);
  if (response.status !== 403) return response;
  return send(path, init, await fetchCsrfToken());
}
