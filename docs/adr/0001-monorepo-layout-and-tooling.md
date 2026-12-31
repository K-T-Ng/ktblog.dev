# ADR 0001: Monorepo layout and tooling

- Status: Accepted

## Context

The frontend, API, contract and infrastructure change together and are maintained by one person with coding agents. Separate repositories would multiply PRs and drift.

## Decision

Use one monorepo: `apps/web`, `apps/api`, `api/openapi.yaml`, `infra/`, `docs/adr/`, plus root `AGENTS.md`, `CODING_STANDARDS.md` and `LICENSE`. The frontend uses pnpm; the backend uses Maven through the Maven Wrapper (`./mvnw`), so contributors do not need a globally installed Maven.

## Consequences

- Cross-cutting changes land in one PR and one review.
- Contributors need a JDK, Node and pnpm (installed through corepack, which Node no longer ships); Maven is pinned by the wrapper.
- CI must scope jobs per app to stay fast.
