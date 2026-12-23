# ADR 0008: Single-VPS deployment behind Cloudflare, gated deploys

- Status: Accepted

## Context

The site is personal and low-traffic; cost and operational simplicity matter more than horizontal scale.

## Decision

Run everything on one Hetzner Cloud VPS (4 GB, Singapore) with docker compose: Caddy, web, api, PostgreSQL and the OTel Collector. Cloudflare sits in front for DNS and proxy, SSL mode Full (strict). GitHub Actions deploys only through the `production` Environment (deploy SSH key stored there, restricted to `main`, owner approval required). The owner provisions the VPS by hand; agents never get SSH access.

## Consequences

- Simple and cheap; the VPS is a single point of failure.
- The VPS stays a single point of failure for availability, but no longer for data: see [ADR 0010](0010-encrypted-off-site-database-backups.md).
- No secrets in the repo; the deploy SSH key lives in the `production` Environment.
- Every deploy needs the owner's approval.
