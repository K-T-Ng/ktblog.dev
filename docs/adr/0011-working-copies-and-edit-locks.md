# ADR 0011: Working copies and edit locks

- Status: Accepted

## Context

The admin writes posts, projects and the About page in the browser, with autosave. Readers must never see unfinished work, and two editors must never overwrite each other. With one admin, the real conflict is two tabs or devices of the same person.

## Decision

- **Working copy apart from the published version.** Each kind has a working-copy table and a published table. Saving changes only the working copy; publishing copies it to the published table. Unpublishing hides the published row and keeps it, which reserves the slug and the first publish date. Public queries read only the published tables.
- **One `content_items` row per item** holds what all kinds share, including the revision and the edit lock. Every write to an item is one transaction that first locks this row with `SELECT … FOR UPDATE`, which serialises save, publish, takeover and delete.
- **The edit lock is a lease in PostgreSQL:** a secret token per browser tab with an expiry, renewed while the editor is open. Another tab can take it over, which makes the old token worthless. An expired lease only lets others acquire it: as long as the token still matches, nobody else has written, so its holder may continue. Expiry uses the database clock, `clock_timestamp()`, because `now()` is the start of a transaction that may have waited for the row lock.
- **A revision number** grows with each change of the working copy. Saving and publishing must name the current one, as a second guard. The one exception is the retry of a save whose answer was lost: it succeeds when the stored revision is exactly one higher and the content is equal.

Alternatives considered:

- Working and published columns in one row: fewer tables, but every public query must pick the right columns.
- One JSONB table for all kinds: least schema, but loses column constraints and complicates the full-text search planned in ADR 0003.
- A version table with history: more than v1 needs; `posts` can later be fed from one.
- A database lock held while editing: a transaction would stay open for hours and hold a pooled connection.
- A revision check only (optimistic): two tabs could both type, and one would lose its work at save.
- A Redis lock: another container, and not atomic with the PostgreSQL write.

## Consequences

- A public query cannot return unfinished text by mistake.
- Each kind needs two tables, and a new field must be added to both and to the copy between them.
- There is no version history: discarding changes cannot be undone.
- A tab that loses the lock keeps its unsaved text on screen, but the new holder does not receive it.
- Once content exists in this shape, changing it needs a data migration.
