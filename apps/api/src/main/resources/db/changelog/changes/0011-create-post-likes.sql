--liquibase formatted sql

-- Likes hang on content_items, so that other kinds can get them later without moving data.
--changeset ktblog:0011-create-post-likes
CREATE TABLE post_likes (
    item_id    BIGINT      NOT NULL REFERENCES content_items (id) ON DELETE CASCADE,
    user_id    BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (item_id, user_id)
);
CREATE INDEX post_likes_user_idx ON post_likes (user_id);
--rollback DROP TABLE post_likes;
