--liquibase formatted sql

-- ADR 0011: the About page, which starts with the text the web app showed until now, already published.
--changeset ktblog:0010-create-about
CREATE TABLE about_draft (
    item_id BIGINT PRIMARY KEY REFERENCES content_items (id) ON DELETE CASCADE,
    body    TEXT   NOT NULL DEFAULT '',
    stack   JSONB  NOT NULL DEFAULT '[]'
);

CREATE TABLE about_page (
    item_id BIGINT PRIMARY KEY REFERENCES content_items (id) ON DELETE CASCADE,
    body    TEXT   NOT NULL,
    stack   JSONB  NOT NULL
);

INSERT INTO content_items (kind) VALUES ('about');
INSERT INTO about_draft (item_id, body, stack)
    SELECT id,
        E'Hi, I''m K-T-Ng, a backend engineer who writes about software and builds side projects. This blog is one of them.\n\nThis is placeholder copy; the real content will come later.',
        '[{"name": "backend", "items": ["Kotlin", "Spring Boot", "PostgreSQL"]},
          {"name": "frontend", "items": ["Next.js", "TypeScript", "Tailwind CSS"]},
          {"name": "ops", "items": ["OpenTelemetry", "Docker", "Caddy"]}]'
    FROM content_items WHERE kind = 'about';
INSERT INTO about_page (item_id, body, stack) SELECT item_id, body, stack FROM about_draft;
--rollback DELETE FROM content_items WHERE kind = 'about';
--rollback DROP TABLE about_draft, about_page;
