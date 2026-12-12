# ADR 0004: Backend-owned, code-first OpenAPI contract

- Status: Accepted

## Context

The frontend needs typed access to the API, and hand-written clients drift from the server.

## Decision

The backend owns the contract. springdoc (springdoc-openapi-maven-plugin) generates `api/openapi.yaml` at build time and the file is committed; it is never hand-edited. CI fails if the committed file drifts. The frontend generates its types and client from it with `openapi-typescript`, and CI checks they are in sync.

## Consequences

- The contract always matches the implementation.
- API changes must regenerate `api/openapi.yaml` in the same PR.
- Frontend types are generated, never hand-written.
