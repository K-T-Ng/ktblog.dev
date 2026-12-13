--liquibase formatted sql

--changeset ktblog:0004-create-projects
CREATE TABLE projects (
    id             BIGINT       GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name           VARCHAR(200) NOT NULL,
    summary        VARCHAR(500) NOT NULL,
    description    TEXT         NOT NULL,
    tech_tags      TEXT[]       NOT NULL DEFAULT '{}',
    links          TEXT[]       NOT NULL DEFAULT '{}',
    sort_order     INTEGER      NOT NULL,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX projects_sort_order_idx ON projects (sort_order);
--rollback DROP TABLE projects;
