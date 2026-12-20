--liquibase formatted sql

--changeset ktblog:0007-create-users
CREATE TABLE users (
    id                BIGINT       GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    provider          VARCHAR(16)  NOT NULL CHECK (provider IN ('github', 'google')),
    provider_user_id  VARCHAR(255) NOT NULL,
    display_name      VARCHAR(255) NOT NULL,
    avatar_url        VARCHAR(2048),
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT now(),
    last_login_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT users_provider_identity_uq UNIQUE (provider, provider_user_id)
);
--rollback DROP TABLE users;
