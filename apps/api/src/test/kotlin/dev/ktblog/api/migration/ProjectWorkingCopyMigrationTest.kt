package dev.ktblog.api.migration

import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import kotlin.test.assertEquals

/** Runs 0009 over projects written by the earlier changesets, in a schema of its own. */
class ProjectWorkingCopyMigrationTest {
    private val database = MigrationSchema("project_working_copy_migration_test")

    @BeforeEach
    fun migrate() {
        database.create()
        listOf("0002-create-posts", "0004-create-projects", "0008-separate-post-working-copies")
            .forEach(database::runChangeset)
        database.execute(
            """
            INSERT INTO projects
                (name, summary, description, tech_tags, links, sort_order, created_at, updated_at)
            VALUES
                ('Second', 'S2', 'D2', '{a,b}', '{https://b.example}', 7, '2026-02-01Z', '2026-02-02Z'),
                ('Third', 'S3', 'D3', '{}', '{}', 7, '2026-03-01Z', '2026-03-02Z'),
                ('First', 'S1', 'D1', '{}', '{}', -1, '2026-01-01Z', '2026-01-02Z')
            """,
        )
        database.runChangeset("0009-separate-project-working-copies")
    }

    @AfterEach
    fun cleanUp() = database.drop()

    @Test
    fun `every project stays public, gets a working copy and keeps its place in the order`() {
        val projects =
            database.rows(
                """
                SELECT concat_ws('|', c.kind, c.position, p.visible, d.name, d.summary, d.description, d.tech_tags,
                                 d.links, c.created_at::date, c.updated_at::date)
                FROM projects p
                JOIN project_drafts d USING (item_id)
                JOIN content_items c ON c.id = p.item_id
                ORDER BY c.position
                """,
            )

        assertEquals(
            listOf(
                "project|1|t|First|S1|D1|{}|{}|2026-01-01|2026-01-02",
                "project|2|t|Second|S2|D2|{a,b}|{https://b.example}|2026-02-01|2026-02-02",
                "project|3|t|Third|S3|D3|{}|{}|2026-03-01|2026-03-02",
            ),
            projects,
        )
    }

    @Test
    fun `rolling back keeps the public projects in their order and drops hidden ones`() {
        database.execute("UPDATE projects SET visible = FALSE WHERE name = 'Third'")

        database.rollBack("0009-separate-project-working-copies")

        assertEquals(
            listOf("First|1", "Second|2"),
            database.rows("SELECT concat_ws('|', name, sort_order) FROM projects ORDER BY sort_order"),
        )
        assertEquals(listOf("0"), database.rows("SELECT count(*) FROM content_items WHERE kind = 'project'"))
    }
}
