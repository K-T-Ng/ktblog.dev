--liquibase formatted sql

-- ADR 0011: projects get working copies, and their order moves to the content item.
--changeset ktblog:0009-separate-project-working-copies
CREATE TABLE project_drafts (
    item_id     BIGINT       PRIMARY KEY REFERENCES content_items (id) ON DELETE CASCADE,
    name        VARCHAR(200) NOT NULL DEFAULT '',
    summary     VARCHAR(500) NOT NULL DEFAULT '',
    description TEXT         NOT NULL DEFAULT '',
    tech_tags   TEXT[]       NOT NULL DEFAULT '{}',
    links       TEXT[]       NOT NULL DEFAULT '{}'
);

ALTER TABLE projects
    ADD COLUMN item_id BIGINT,
    ADD COLUMN visible BOOLEAN;

UPDATE projects SET item_id = nextval(pg_get_serial_sequence('content_items', 'id')), visible = TRUE;
INSERT INTO content_items (id, kind, position, created_at, updated_at)
    OVERRIDING SYSTEM VALUE
    SELECT item_id, 'project', row_number() OVER (ORDER BY sort_order, id), created_at, updated_at FROM projects;
INSERT INTO project_drafts (item_id, name, summary, description, tech_tags, links)
    SELECT item_id, name, summary, description, tech_tags, links FROM projects;

ALTER TABLE projects
    ALTER COLUMN item_id SET NOT NULL,
    ALTER COLUMN visible SET NOT NULL,
    ADD CONSTRAINT projects_item_id_key UNIQUE (item_id),
    ADD CONSTRAINT projects_item_id_fkey FOREIGN KEY (item_id) REFERENCES content_items (id) ON DELETE CASCADE,
    DROP COLUMN sort_order;
-- Before this changeset every project was public, so hidden ones cannot be kept.
--rollback DELETE FROM projects WHERE NOT visible;
--rollback ALTER TABLE projects ADD COLUMN sort_order INTEGER;
--rollback UPDATE projects p SET sort_order = c.position FROM content_items c WHERE c.id = p.item_id;
--rollback ALTER TABLE projects ALTER COLUMN sort_order SET NOT NULL, DROP COLUMN item_id, DROP COLUMN visible;
--rollback CREATE INDEX projects_sort_order_idx ON projects (sort_order);
--rollback DELETE FROM content_items WHERE kind = 'project';
--rollback DROP TABLE project_drafts;
