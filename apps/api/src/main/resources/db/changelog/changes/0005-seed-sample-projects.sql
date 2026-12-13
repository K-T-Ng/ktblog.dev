--liquibase formatted sql

--changeset ktblog:0005-seed-sample-projects context:dev
INSERT INTO projects (name, summary, description, tech_tags, links, sort_order) VALUES
    ('ktblog.dev', 'This site: a personal blog and portfolio.',
     'A Next.js frontend and a Kotlin Spring Boot API, observed with OpenTelemetry.',
     ARRAY['Kotlin', 'Spring Boot', 'Next.js', 'OpenTelemetry'], ARRAY['https://github.com/K-T-Ng/ktblog.dev'], 1),
    ('Sample CLI tool', 'A small command line utility.',
     'A placeholder project used to exercise the projects page.',
     ARRAY['Kotlin'], ARRAY['https://example.com/sample-cli'], 2);
--rollback DELETE FROM projects WHERE name IN ('ktblog.dev', 'Sample CLI tool');
