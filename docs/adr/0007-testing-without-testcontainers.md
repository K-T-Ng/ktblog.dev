# ADR 0007: Testing without Testcontainers

- Status: Accepted

## Context

Coding agents have no Docker, so Testcontainers cannot run in their environment, but database tests must still run against real PostgreSQL.

## Decision

Tests needing a database read `TEST_DATABASE_URL` (JDBC), `TEST_DATABASE_USERNAME` and `TEST_DATABASE_PASSWORD`. Testcontainers is not used anywhere. CI supplies PostgreSQL via a GitHub Actions `services: postgres` container with the same variables. There are no full-stack end-to-end tests yet; the owner tries changes by hand before merging.

## Consequences

- Local database tests require a reachable PostgreSQL configured through the variables, and a user that may create databases: each test run makes its own, so that concurrent runs cannot change each other's rows.
- Database tests run the same way locally and in CI, given a reachable PostgreSQL.
- No Docker dependency in the test code.
