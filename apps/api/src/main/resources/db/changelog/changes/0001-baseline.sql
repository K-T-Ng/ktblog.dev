--liquibase formatted sql

--changeset ktblog:0001-baseline
CREATE TABLE schema_baseline (
    id         SMALLINT    PRIMARY KEY,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
--rollback DROP TABLE schema_baseline;
