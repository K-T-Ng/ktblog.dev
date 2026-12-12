# ADR 0005: OAuth2 handled by the backend, cookie session, CSRF

- Status: Accepted

## Context

Readers log in with GitHub or Google to like and comment; the owner administers content. We want no extra identity infrastructure.

## Decision

Spring is the OAuth2 client (Authorization Code + PKCE) for GitHub and Google and issues its own session in an `httpOnly; Secure; SameSite=Lax` cookie. Admin is an allowlist of the owner's GitHub user id. No external IdP server (no Keycloak/Auth0). CSRF uses Spring Security `CookieCsrfTokenRepository`; the frontend sends the `XSRF-TOKEN` cookie value in `X-XSRF-TOKEN` on every POST/PUT/PATCH/DELETE. Behind Cloudflare, the client IP comes from `CF-Connecting-IP`, trusted only from Cloudflare/Caddy.

## Consequences

- OAuth and session tokens never reach browser JavaScript; only the CSRF token cookie is readable by it.
- Same-origin routing (ADR 0002) makes SameSite=Lax cookies work.
- Adding a provider means backend configuration only.
