--liquibase formatted sql

-- Exactly one row: the settings hold for the whole site.
--changeset ktblog:0015-create-comment-settings
CREATE TABLE comment_settings (
    id     BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
    paused BOOLEAN NOT NULL DEFAULT FALSE
);
INSERT INTO comment_settings DEFAULT VALUES;
--rollback DROP TABLE comment_settings;
