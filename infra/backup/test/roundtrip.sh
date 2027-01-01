#!/usr/bin/env bash
# Backs up and restores a sample database with the production `backup` service (CI job `infra`).
# Needs Docker, plus the other variables compose.prod.yaml requires.
set -euo pipefail
cd "$(dirname "$0")/../.." # infra/

export DATABASE_USERNAME=roundtrip DATABASE_PASSWORD=roundtrip-database-password
export BACKUP_R2_ENDPOINT=http://s3:9090
export BACKUP_R2_ACCESS_KEY_ID=roundtrip-key-id BACKUP_R2_SECRET_ACCESS_KEY=roundtrip-secret-key
export BACKUP_ENCRYPTION_PASSWORD='roundtrip encryption password'
work=$(mktemp -d)

dc() { docker compose -p ktblog-backup-test -f compose.prod.yaml -f backup/test/compose.test.yaml "$@"; }
fail() { echo "FAIL: $*" >&2; exit 1; }
cleanup() {
  status=$?
  if [ "$status" -ne 0 ]; then dc logs --no-color postgres otel-collector s3 || true; fi
  dc down --volumes --remove-orphans >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT

sql() { dc exec -T postgres psql -U "$DATABASE_USERNAME" -d "$1" -v ON_ERROR_STOP=1 -At "${@:2}"; }
# The image's own aws client, pointed at the same endpoint with the same credentials as a backup.
s3() {
  # shellcheck disable=SC2016 # expanded inside the container
  dc run --rm -T --no-deps --entrypoint sh backup -c \
    'AWS_ACCESS_KEY_ID="$S3_ACCESS_KEY_ID" AWS_SECRET_ACCESS_KEY="$S3_SECRET_ACCESS_KEY" AWS_DEFAULT_REGION="$S3_REGION" exec aws --endpoint-url "$S3_ENDPOINT" s3 "$@"' \
    sh "$@"
}
objects() { s3 ls --recursive s3://ktblog-backups | awk '{print $4}'; }
# The manual backup command of the runbook; extra arguments are options of `run`.
backup() { dc run --rm -T -e SCHEDULE='**None**' "$@" backup; }
logged() { dc logs --no-color "$1" | grep -cF -- "$2" || true; }
# Runs a command once a second until it succeeds, for up to 30 tries.
retry() {
  for _ in $(seq 30); do
    if "$@"; then return; fi
    sleep 1
  done
  fail "gave up on: $*"
}
has_logged() { [ "$(logged "$1" "$2")" -ge 1 ]; }
wait_for_log() { retry has_logged "$1" "$2"; }

dc up -d --wait postgres
dc up -d otel-collector s3
# The first start of postgres restarts the server once; TCP only answers after that.
retry dc exec -T postgres pg_isready -q -h 127.0.0.1

echo "== the scheduled service starts with the production schedule"
dc up -d backup
wait_for_log backup 'Cron job scheduled: 0 21 * * *'
dc stop backup

echo "== sample data on the real schema"
cat ../apps/api/src/main/resources/db/changelog/changes/*.sql | sql ktblog >/dev/null
sql ktblog >/dev/null <<'SQL'
INSERT INTO users (provider, provider_user_id, display_name) VALUES ('github', '1', 'Sample reader');
INSERT INTO spring_session VALUES ('p', 's', 0, 0, 60, 60, '1');
INSERT INTO spring_session_attributes VALUES ('p', 'a', '\x00');
INSERT INTO post_likes (item_id, user_id) SELECT posts.item_id, users.id FROM posts, users;
SQL
retry s3 mb s3://ktblog-backups

echo "== backup"
backup
key=$(objects)
[[ "$key" =~ ^ktblog/ktblog_[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:]{8}Z\.dump\.enc$ ]] || fail "unexpected objects: $key"

echo "== the uploaded object is encrypted with the backup password"
s3 cp "s3://ktblog-backups/$key" - >"$work/backup.dump.enc"
if dc exec -T postgres pg_restore --list <"$work/backup.dump.enc" >/dev/null 2>&1; then fail "the object is not encrypted"; fi
openssl enc -d -aes-256-cbc -pbkdf2 -iter 100000 -pass env:BACKUP_ENCRYPTION_PASSWORD \
  -in "$work/backup.dump.enc" -out "$work/backup.dump"
dc exec -T postgres pg_restore --list <"$work/backup.dump" >/dev/null

echo "== success record"
wait_for_log otel-collector 'Body: Str(backup succeeded)'
wait_for_log otel-collector 'service.name: Str(ktblog-backup)'
wait_for_log otel-collector "backup.object: Str($key)"

echo "== restore into a new database"
dc run --rm -T -e BACKUP_FILE="$key" -e CREATE_DATABASE=yes -e POSTGRES_DATABASE=ktblog_restored backup
# The changesets above fill the content tables. The first two columns cover each table's primary key.
for table in posts projects users content_items post_drafts project_drafts about_draft about_page post_likes; do
  expected=$(sql ktblog -c "SELECT * FROM $table ORDER BY 1, 2")
  [ -n "$expected" ] || fail "no sample rows in $table"
  [ "$(sql ktblog_restored -c "SELECT * FROM $table ORDER BY 1, 2")" = "$expected" ] || fail "$table differs after restore"
done
for table in spring_session spring_session_attributes; do
  [ "$(sql ktblog_restored -c "SELECT count(*) FROM $table")" = 0 ] || fail "$table is not empty after restore"
done

echo "== unreachable database"
succeeded=$(logged otel-collector 'Body: Str(backup succeeded)')
dc stop postgres
if backup --no-deps; then fail "the backup succeeded without a database"; fi
wait_for_log otel-collector 'Body: Str(backup failed)'
wait_for_log otel-collector 'exit_code: Int('
[ "$(logged otel-collector 'Body: Str(backup succeeded)')" = "$succeeded" ] || fail "a failed run reported success"
[ "$(objects)" = "$key" ] || fail "a failed run uploaded an object"

echo "== no credentials in the records"
for secret in "$DATABASE_PASSWORD" "$BACKUP_R2_ACCESS_KEY_ID" "$BACKUP_R2_SECRET_ACCESS_KEY" "$BACKUP_ENCRYPTION_PASSWORD"; do
  [ "$(logged otel-collector "$secret")" = 0 ] || fail "a secret reached the collector"
done
echo "Backup round trip passed."
