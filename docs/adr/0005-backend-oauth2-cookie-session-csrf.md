# ADR 0005: OAuth2 handled by the backend, cookie session, CSRF

- Status: Accepted

## Context

Readers log in with GitHub or Google to like and comment; the owner administers content. We want no extra identity infrastructure.

## Decision

Spring is the OAuth2 client (Authorization Code + PKCE) for GitHub and Google and issues its own session in an `httpOnly; Secure; SameSite=Lax` cookie. Admin is an allowlist of the owner's GitHub user id. No external IdP server (no Keycloak/Auth0). CSRF uses Spring Security `CookieCsrfTokenRepository`; the frontend sends the `XSRF-TOKEN` cookie value in `X-XSRF-TOKEN` on every POST/PUT/PATCH/DELETE. Behind Cloudflare, the client IP comes from `CF-Connecting-IP`, trusted only from Cloudflare/Caddy. Today Caddy validates that header and forwards it (`infra/caddy/Caddyfile.prod`), and the API does not read it.

### Sessions

- Sessions are stored in PostgreSQL through Spring Session JDBC; Liquibase owns the tables (`0006-create-spring-session.sql`).
- A stored session that can no longer be deserialized (for example after a session class was renamed) is deleted, and the request is handled as signed out.
- A signed-in session expires after 30 days idle, one that is not signed in after 10 minutes idle. Anyone can create the latter (opening the login endpoint does), so it is short-lived; a sign-in that takes longer than that at the provider fails. The `SESSION` cookie lives 400 days, the longest a browser keeps one, so the server-side timeout is what ends a session.
- The signed-in principal (`SignedInUser`) holds only the internal user id, the provider and the admin flag, no personal data. Name and avatar are read from `users` on each request. Besides it, the session only holds sign-in flow state, such as the return path.
- Sessions are indexed by the internal user id (Spring Session's principal name), so that all sessions of a user can be ended, for example when the account is deleted.
- A session whose user no longer exists counts as signed out, also when ending it failed.

### CSRF token endpoint

`GET /api/auth/csrf` returns the raw token, the same value as the `XSRF-TOKEN` cookie. `SpaCsrfTokenRequestHandler` compares a token sent in the `X-XSRF-TOKEN` header as a raw value, so the XOR-masked token that Spring hands to a controller argument is always rejected with 403.

### Return path

The `next` parameter of `GET /api/auth/login/{provider}` is followed only if it is a same-site path, otherwise the reader goes to `/`. It must be 1 to 2048 characters, start with a single `/` (not `//` or `/\`), contain no control characters, and not point to `/api` or the login page. The API (`service/ReturnPath.kt`) and the web (`lib/return-path.ts`) apply the same rules.

### Authorization

Requests are denied by default: any route not listed in `SecurityConfig` requires a signed-in user, and `/api/admin/**` requires the admin role. A new public endpoint is added to that list explicitly.

## Consequences

- OAuth and session tokens never reach browser JavaScript; only the CSRF token cookie is readable by it.
- Same-origin routing (ADR 0002) makes SameSite=Lax cookies work.
- Adding a provider takes code, schema and configuration changes:
  - `domain/Provider.kt`
  - `SignInService.profileOf`
  - the registration in `oauth2-clients.yml` and its credentials in `application.yml`
  - a new Liquibase changeset for the `users.provider` and `bans.provider` `CHECK`s
  - the env table in `AGENTS.md`, and the variables in `infra/` and `deploy.yml`
  - credential placeholders in `apps/api/pom.xml` (OpenAPI generation), `apps/api/src/test/resources/application.yml` and `.github/workflows/infra.yml`
  - the secrets table in `docs/runbooks/provision-production.md`
  - `PROVIDERS` in `login-panel.tsx` and `PROVIDER_NAMES` in `user-menu.tsx`
  - the avatar host in the `img-src` Content-Security-Policy of `Caddyfile.prod`
  - the regenerated `api/openapi.yaml` and `schema.d.ts`
