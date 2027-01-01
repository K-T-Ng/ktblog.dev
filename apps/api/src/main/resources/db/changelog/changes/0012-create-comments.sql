--liquibase formatted sql

-- thread_id is null for a top-level comment; reply_to_id names the comment answered. A deleted comment keeps its row
-- without the text, so that it still counts for the rate limit and can hold the place of a placeholder.
--changeset ktblog:0012-create-comments
CREATE TABLE comments (
    id          BIGINT      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    item_id     BIGINT      NOT NULL REFERENCES content_items (id) ON DELETE CASCADE,
    user_id     BIGINT      REFERENCES users (id) ON DELETE SET NULL,
    thread_id   BIGINT      REFERENCES comments (id),
    reply_to_id BIGINT      REFERENCES comments (id),
    body        TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    edited_at   TIMESTAMPTZ,
    deleted_at  TIMESTAMPTZ,
    CHECK ((body IS NULL) = (deleted_at IS NOT NULL)),
    CHECK (user_id IS NOT NULL OR deleted_at IS NOT NULL),
    CHECK ((thread_id IS NULL) = (reply_to_id IS NULL))
);
CREATE INDEX comments_item_idx ON comments (item_id, thread_id, id);
CREATE INDEX comments_thread_idx ON comments (thread_id, id);
CREATE INDEX comments_user_idx ON comments (user_id, created_at);
--rollback DROP TABLE comments;
