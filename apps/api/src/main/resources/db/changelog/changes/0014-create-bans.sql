--liquibase formatted sql

-- Keyed by the provider identity rather than users.id, so that a ban outlives the deletion of the user.
--changeset ktblog:0014-create-bans
CREATE TABLE bans (
    id               BIGINT       GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    provider         VARCHAR(16)  NOT NULL CHECK (provider IN ('github', 'google')),
    provider_user_id VARCHAR(255) NOT NULL,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
    UNIQUE (provider, provider_user_id)
);
--rollback DROP TABLE bans;
