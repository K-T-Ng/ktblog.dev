# ADR 0003: PostgreSQL as content store, Liquibase formatted SQL

- Status: Accepted

## Context

Content (posts, projects, comments) is relational and small. We want reviewable, explicit schema migrations.

## Decision

Store all content in PostgreSQL; article bodies are Markdown in a column. Manage the schema with Liquibase using formatted SQL changelogs. Merged changesets are immutable; changes go in new changesets. Full-text search comes later via `tsvector` + GIN (`english` config) and `pg_trgm`, not on day 0.

## Consequences

- One datastore to operate and back up.
- Migrations are plain SQL, easy to review.
- Search is deferred and will need its own migration.
