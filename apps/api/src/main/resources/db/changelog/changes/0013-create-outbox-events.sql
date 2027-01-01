--liquibase formatted sql

-- Events still to be delivered (ADR 0012). A delivered event is deleted; one that was given up keeps its row with
-- failed_at.
--changeset ktblog:0013-create-outbox-events
CREATE TABLE outbox_events (
    id              BIGINT      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    type            VARCHAR(50) NOT NULL,
    payload         JSONB       NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    attempts        INTEGER     NOT NULL DEFAULT 0,
    failed_at       TIMESTAMPTZ
);
CREATE INDEX outbox_events_due_idx ON outbox_events (next_attempt_at) WHERE failed_at IS NULL;
--rollback DROP TABLE outbox_events;
