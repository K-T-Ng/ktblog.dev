--liquibase formatted sql

--changeset ktblog:0003-seed-sample-posts context:dev
INSERT INTO posts (title, slug, summary, body, published_at) VALUES
    ('Hello, ktblog', 'hello-ktblog', 'The first post on the new blog.',
     E'# Hello, ktblog\n\nWelcome to the blog.', now() - interval '2 days'),
    ('Observing a Spring Boot API', 'observing-a-spring-boot-api', 'Traces, metrics and logs from day one.',
     E'# Observing a Spring Boot API\n\nTraces, metrics and logs from day one.', now() - interval '1 day'),
    ('Unpublished draft', 'unpublished-draft', 'Not visible to readers yet.',
     E'# Draft\n\nWork in progress.', NULL);
--rollback DELETE FROM posts WHERE slug IN ('hello-ktblog', 'observing-a-spring-boot-api', 'unpublished-draft');
