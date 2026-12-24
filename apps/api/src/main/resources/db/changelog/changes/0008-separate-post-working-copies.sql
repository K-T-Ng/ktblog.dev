--liquibase formatted sql

-- ADR 0011: one content_items row per item, working copies apart from the published rows.
--changeset ktblog:0008-separate-post-working-copies
CREATE TABLE content_items (
    id              BIGINT      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    kind            VARCHAR(20) NOT NULL CHECK (kind IN ('post', 'project', 'about')),
    revision        BIGINT      NOT NULL DEFAULT 0,
    lock_token      UUID,
    lock_expires_at TIMESTAMPTZ,
    position        INTEGER     CHECK (position IS NULL OR kind = 'project'),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX content_items_about_idx ON content_items (kind) WHERE kind = 'about';

CREATE TABLE post_drafts (
    item_id BIGINT       PRIMARY KEY REFERENCES content_items (id) ON DELETE CASCADE,
    title   VARCHAR(200) NOT NULL DEFAULT '',
    slug    VARCHAR(200) NOT NULL DEFAULT '',
    summary VARCHAR(500) NOT NULL DEFAULT '',
    body    TEXT         NOT NULL DEFAULT ''
);

ALTER TABLE posts
    ADD COLUMN item_id BIGINT,
    ADD COLUMN visible BOOLEAN;

UPDATE posts SET item_id = nextval(pg_get_serial_sequence('content_items', 'id'));
INSERT INTO content_items (id, kind, created_at, updated_at)
    OVERRIDING SYSTEM VALUE
    SELECT item_id, 'post', created_at, updated_at FROM posts;
ALTER TABLE posts
    ADD CONSTRAINT posts_item_id_key UNIQUE (item_id),
    ADD CONSTRAINT posts_item_id_fkey FOREIGN KEY (item_id) REFERENCES content_items (id) ON DELETE CASCADE;
INSERT INTO post_drafts (item_id, title, slug, summary, body)
    SELECT item_id, title, slug, summary, body FROM posts;

-- Posts that readers cannot see now (no date, or a date still to come) stay as working copies only.
DELETE FROM posts WHERE published_at IS NULL OR published_at > now();

ALTER TABLE posts
    ALTER COLUMN updated_at DROP NOT NULL,
    ALTER COLUMN updated_at DROP DEFAULT;
UPDATE posts SET visible = TRUE, updated_at = NULL;
ALTER TABLE posts
    ALTER COLUMN item_id SET NOT NULL,
    ALTER COLUMN visible SET NOT NULL,
    ALTER COLUMN published_at SET NOT NULL;
--rollback ALTER TABLE posts ALTER COLUMN published_at DROP NOT NULL;
--rollback UPDATE posts SET published_at = NULL WHERE NOT visible;
--rollback INSERT INTO posts (item_id, title, slug, summary, body, visible, created_at, updated_at) SELECT d.item_id, d.title, d.slug, d.summary, d.body, FALSE, c.created_at, c.updated_at FROM post_drafts d JOIN content_items c ON c.id = d.item_id WHERE d.item_id NOT IN (SELECT item_id FROM posts);
--rollback UPDATE posts p SET updated_at = c.updated_at FROM content_items c WHERE c.id = p.item_id AND p.updated_at IS NULL;
--rollback ALTER TABLE posts ALTER COLUMN updated_at SET DEFAULT now(), ALTER COLUMN updated_at SET NOT NULL, DROP COLUMN item_id, DROP COLUMN visible;
--rollback DROP TABLE post_drafts, content_items;
