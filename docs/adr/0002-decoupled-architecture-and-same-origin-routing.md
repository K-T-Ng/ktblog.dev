# ADR 0002: Decoupled Next.js + Spring Boot with same-origin routing

- Status: Accepted

## Context

The site is both a content site (needs SEO) and a showcase full-stack project. We want a real API boundary without CORS complexity.

## Decision

Run a Next.js frontend, a Kotlin/Spring Boot API and PostgreSQL as separate services. Caddy routes `ktblog.dev/api/*` (including OAuth callbacks `/api/auth/callback/*`) to Spring and everything else to Next.js, so the browser only talks to `ktblog.dev`. Spring publishes no port; Next.js server-side code calls `http://api:8080` on the internal network and forwards the reader's cookies. The local dev compose mirrors production, Caddy included.

## Consequences

- No CORS configuration; cookies are first-party.
- Dev and production share the same topology (Caddy, same-origin routing); only telemetry exporters differ (ADR 0006).
- Server-side calls must forward cookies explicitly.
