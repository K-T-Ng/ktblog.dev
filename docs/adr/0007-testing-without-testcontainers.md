# ADR 0007: Testing without Testcontainers

- Status: Accepted

## Context

Coding agents have no Docker, so Testcontainers cannot run in their environment, but database tests must still run against real PostgreSQL.

## Decision

Tests needing a database read `TEST_DATABASE_URL` (JDBC), `TEST_DATABASE_USERNAME` and `TEST_DATABASE_PASSWORD`. Testcontainers is not used anywhere. CI supplies PostgreSQL via a GitHub Actions `services: postgres` container with the same variables. Full-stack e2e tests run in CI only.

## Consequences

- Local database tests require a reachable PostgreSQL configured through the variables.
- Behaviour is identical locally and in CI.
- No Docker dependency in the test code.
