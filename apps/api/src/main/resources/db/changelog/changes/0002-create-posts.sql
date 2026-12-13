--liquibase formatted sql

--changeset ktblog:0002-create-posts
CREATE TABLE posts (
    id           BIGINT       GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    title        VARCHAR(200) NOT NULL,
    slug         VARCHAR(200) NOT NULL UNIQUE,
    summary      VARCHAR(500) NOT NULL,
    body         TEXT         NOT NULL,
    published_at TIMESTAMPTZ,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX posts_published_at_idx ON posts (published_at DESC);
--rollback DROP TABLE posts;
