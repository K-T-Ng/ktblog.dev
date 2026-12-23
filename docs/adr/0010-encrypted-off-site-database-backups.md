# ADR 0010: Encrypted off-site database backups in Cloudflare R2

- Status: Accepted

## Context

PostgreSQL holds all content in one volume on the single VPS (ADR 0008). Losing the server, the volume or the Hetzner account, or deleting or corrupting content by mistake, must not lose it for good. The database is small and written rarely.

## Decision

- **Daily logical dump** of the production database to a private Cloudflare R2 bucket: a different company from the VPS host. Up to 24 hours of data loss is accepted, and deploys do not take a backup first.
- **Existing image** `itbm/postgres-backup-s3`, run as a compose service and pinned by digest. It uses the official `pg_dump` and covers scheduling, upload, hooks and restore, so there is no image of our own to maintain.
- **Encryption with a password** (AES-256-CBC, PBKDF2) before upload. An `age` public key would stop the VPS from decrypting old backups, but the image does not support it, and someone on the VPS can read the live database anyway.
- **365-day retention** of every daily backup: an R2 lifecycle rule deletes objects after 365 days, and a bucket lock of the same length prevents deleting or overwriting them before that. R2 tokens have no add-only permission, so without the lock a compromised VPS could delete every backup.

Alternatives considered:

- More frequent dumps or continuous WAL archiving (pgBackRest, WAL-G): too much upkeep for this size.
- Hetzner Object Storage (same account risk, monthly fee), Backblaze B2, or the owner's PC (not automatic).
- A cron job on the host: not reviewed or versioned, and changed only by hand over SSH.
- Our own image (keeps `age` and monthly backups, but we would maintain its Dockerfile, script and publishing), `nfrastack/db-backup` (reimplements the dump instead of using `pg_dump`) or `jonasbpa/db-backup` (two weeks old when assessed).
- 30 daily plus 12 monthly backups: the image has no monthly option, and storage is free at this size.
- A backup before each deploy: few deploys and little traffic do not justify it.

## Consequences

- **Accepted risk:** a small third-party project's image holds the database password, the R2 token and the backup password. Pinning the digest means its code changes only through a reviewed PR.
- A bad migration can lose up to a day of content.
- Without the backup password the backups are unreadable, so copies are kept outside GitHub and the VPS. After a password change, the old one is needed for another 365 days.
- Deleting a backup early means the owner removes the lock rule first. Deleted personal data stays in backups for up to 12 months, which the privacy text must say once readers can delete their account.
- Only PostgreSQL is backed up. A new stateful volume or store needs its own backup decision.
- The image's `pg_dump` must not be older than the server: check that a matching image exists before a PostgreSQL major upgrade.
