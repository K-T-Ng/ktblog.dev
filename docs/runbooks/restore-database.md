# Runbook: restore the database

Owner-only. Backups are encrypted copies of the production database, made daily at 21:00 UTC and kept for 365 days ([ADR 0010](../adr/0010-encrypted-off-site-database-backups.md); setup in [provision-production.md §10](provision-production.md#10-backups)). Session rows are not backed up, so everyone signs in again after a restore.

**Backup password:** after changing it, keep the old one for 365 days. Older backups can only be decrypted with the password that was in use when they were made.

Download or pick a backup in the Cloudflare dashboard: R2 → `ktblog-backups` → `ktblog/`. Object names are `ktblog_<UTC time>.dump.enc`.

## Restore drill

Proves that a backup is usable. Run it at go-live, every quarter and before each PostgreSQL major upgrade, **on your own machine, never on the VPS** (needs Docker and OpenSSL 1.1.1 or later). It does not touch production.

1. Download the newest backup into a new, empty directory and `cd` into it.
2. Decrypt it with the password from 1Password, **not** the copy on the VPS, so the drill also proves the stored password is right:

   ```sh
   read -rs BACKUP_PASSWORD && export BACKUP_PASSWORD   # paste it, then press Enter
   openssl enc -d -aes-256-cbc -pbkdf2 -iter 100000 -pass env:BACKUP_PASSWORD -in ./*.dump.enc -out ktblog.dump
   ```

3. Load it into a throwaway PostgreSQL:

   ```sh
   docker run -d --name ktblog-drill -e POSTGRES_PASSWORD=drill postgres:18
   until docker exec ktblog-drill pg_isready -h 127.0.0.1 -U postgres; do sleep 1; done
   docker exec ktblog-drill createdb -U postgres ktblog
   docker exec -i ktblog-drill pg_restore -U postgres -d ktblog --no-owner --exit-on-error < ktblog.dump
   ```

4. Check the contents:

   ```sh
   docker exec ktblog-drill psql -U postgres -d ktblog \
     -c 'SELECT count(*) AS posts, count(*) FILTER (WHERE visible) AS visible_posts FROM posts' \
     -c 'SELECT count(*) AS projects, count(*) FILTER (WHERE visible) AS visible_projects FROM projects' \
     -c 'SELECT (SELECT count(*) FROM content_items) AS content_items, (SELECT count(*) FROM post_drafts) AS post_drafts, (SELECT count(*) FROM project_drafts) AS project_drafts, (SELECT count(*) FROM about_draft) AS about_draft, (SELECT count(*) FROM about_page) AS about_page, (SELECT count(*) FROM users) AS users' \
     -c 'SELECT (SELECT count(*) FROM spring_session) AS sessions, (SELECT count(*) FROM spring_session_attributes) AS session_attributes' \
     -c 'SELECT slug, published_at FROM posts WHERE visible ORDER BY published_at DESC, id DESC LIMIT 1'
   ```

   `posts` and `projects` also hold unpublished rows (`visible = false`: published once, then unpublished; never-published drafts are only in the draft tables), so compare the site with the visible counts, and the admin lists, which include drafts, with `post_drafts` and `project_drafts`:

   - `visible_posts` and `visible_projects` match what the site shows, and the newest post on the site is the one listed.
   - `post_drafts` and `project_drafts` match the admin lists.
   - `about_draft` and `about_page` are 1, `content_items` equals `post_drafts + project_drafts + 1` (the About page), and `users` is what you expect.
   - Both session counts are 0.

5. Delete the container and the decrypted data:

   ```sh
   docker rm -fv ktblog-drill
   rm ktblog.dump ./*.dump.enc
   unset BACKUP_PASSWORD
   ```

## Production restore

Replaces the production database with a backup. Run on the VPS in `/opt/ktblog`. On a rebuilt VPS, [provision it](provision-production.md) and deploy first, then follow the same steps.

**Restoring brings back what was deleted after the backup was taken**, including comments, likes and accounts that readers deleted, and bans that were lifted since. Bans made since are lost.

1. Restore into a **new** database, `ktblog_restored`; the live database is not touched. Copy the object name from the dashboard.

   ```sh
   cd /opt/ktblog
   docker compose -f compose.prod.yaml exec -T postgres sh -c 'dropdb -U "$POSTGRES_USER" --if-exists ktblog_restored'
   docker compose -f compose.prod.yaml run --rm -e CREATE_DATABASE=yes -e POSTGRES_DATABASE=ktblog_restored \
     -e BACKUP_FILE='ktblog/ktblog_<timestamp>.dump.enc' backup
   ```

   **Stop if it reports an error.** It must end with `Database restore completed successfully`. For a backup made with an earlier password, run `read -rs ENCRYPTION_PASSWORD && export ENCRYPTION_PASSWORD` first and add `-e ENCRYPTION_PASSWORD` to the `run` command.

2. Swap the databases. The dynamic parts of the site are down until step 4.

   ```sh
   docker compose -f compose.prod.yaml stop api
   docker compose -f compose.prod.yaml exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d postgres -v ON_ERROR_STOP=1 \
     -c "ALTER DATABASE ktblog RENAME TO ktblog_broken" -c "ALTER DATABASE ktblog_restored RENAME TO ktblog"'
   ```

   **Stop if it reports an error**, and do not start anything until both renames have succeeded:

   - The first rename failed (for example, `ktblog_broken` is left from an earlier restore): nothing changed. Fix the cause, such as dropping the old `ktblog_broken` once you no longer need it, and run the `psql` command again.
   - Only the second rename failed: there is no `ktblog` database. Fix the cause and run the `psql` command with only its second `-c`.

3. **When undoing a bad migration**, first set `IMAGE_TAG` in `.env` to the version that matches the backup; otherwise `api` applies the migration again on startup. The next deploy overwrites `.env`, so revert the migration on `main` before approving one.

4. Start the site again:

   ```sh
   docker compose -f compose.prod.yaml up -d api
   docker compose -f compose.prod.yaml up -d --force-recreate web   # drops cached pages
   ```

5. Check `https://ktblog.dev` and sign in. When you no longer need the old data:

   ```sh
   docker compose -f compose.prod.yaml exec -T postgres sh -c 'dropdb -U "$POSTGRES_USER" ktblog_broken'
   ```
