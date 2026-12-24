package dev.ktblog.api.migration

import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.core.io.ByteArrayResource
import org.springframework.core.io.ClassPathResource
import org.springframework.core.io.Resource
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.jdbc.datasource.SingleConnectionDataSource
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator
import kotlin.test.assertEquals

/** Runs 0008 over posts written by the earlier changesets, in a schema of its own. */
class WorkingCopyMigrationTest {
    private val dataSource =
        SingleConnectionDataSource(
            System.getenv("TEST_DATABASE_URL"),
            System.getenv("TEST_DATABASE_USERNAME"),
            System.getenv("TEST_DATABASE_PASSWORD"),
            true,
        )
    private val jdbc = JdbcClient.create(dataSource)

    @BeforeEach
    fun migrate() {
        execute("DROP SCHEMA IF EXISTS $SCHEMA CASCADE")
        execute("CREATE SCHEMA $SCHEMA")
        execute("SET search_path TO $SCHEMA")
        runChangeset("0002-create-posts")
        execute(
            """
            INSERT INTO posts (title, slug, summary, body, published_at, created_at, updated_at) VALUES
                ('Public', 'public', 'S1', 'B1', '2026-01-02Z', '2026-01-01Z', '2026-01-03Z'),
                ('Draft', 'draft', 'S2', 'B2', NULL, '2026-02-01Z', '2026-02-02Z'),
                ('Future', 'future', 'S3', 'B3', now() + interval '1 day', '2026-03-01Z', '2026-03-02Z')
            """,
        )
        runChangeset("0008-separate-post-working-copies")
    }

    @AfterEach
    fun cleanUp() {
        execute("DROP SCHEMA $SCHEMA CASCADE")
        dataSource.destroy()
    }

    @Test
    fun `every post gets an item and a working copy with its text and dates`() {
        val drafts =
            rows(
                """
                SELECT concat_ws('|', c.kind, c.revision, d.title, d.slug, d.summary, d.body,
                                 c.created_at::date, c.updated_at::date)
                FROM post_drafts d JOIN content_items c ON c.id = d.item_id
                ORDER BY c.created_at
                """,
            )

        assertEquals(
            listOf(
                "post|0|Public|public|S1|B1|2026-01-01|2026-01-03",
                "post|0|Draft|draft|S2|B2|2026-02-01|2026-02-02",
                "post|0|Future|future|S3|B3|2026-03-01|2026-03-02",
            ),
            drafts,
        )
    }

    @Test
    fun `a public post stays public with no update date, and the rest become drafts only`() {
        val published =
            rows(
                """
                SELECT concat_ws('|', p.slug, d.slug, p.visible, coalesce(p.updated_at::text, 'never'))
                FROM posts p JOIN post_drafts d USING (item_id)
                """,
            )

        assertEquals(listOf("public|public|t|never"), published)
    }

    @Test
    fun `rolling back restores every post with its publication and update dates`() {
        rollBack("0008-separate-post-working-copies")

        val posts =
            rows(
                """
                SELECT concat_ws('|', slug, coalesce(published_at::date::text, 'unpublished'), updated_at::date)
                FROM posts ORDER BY created_at
                """,
            )

        assertEquals(
            listOf(
                "public|2026-01-02|2026-01-03",
                "draft|unpublished|2026-02-02",
                "future|unpublished|2026-03-02",
            ),
            posts,
        )
    }

    @Test
    fun `deleting an item removes its working copy and published post`() {
        execute("DELETE FROM content_items")

        assertEquals(listOf("0"), rows("SELECT (SELECT count(*) FROM posts) + (SELECT count(*) FROM post_drafts)"))
    }

    private fun runChangeset(changeset: String) = runScript(changelog(changeset))

    // Liquibase's formatted SQL keeps each rollback statement in a comment.
    private fun rollBack(changeset: String) {
        val statements =
            changelog(changeset)
                .getContentAsString(Charsets.UTF_8)
                .lines()
                .filter { it.startsWith(ROLLBACK) }
                .joinToString("\n") { it.removePrefix(ROLLBACK) }
        runScript(ByteArrayResource(statements.toByteArray()))
    }

    private fun changelog(changeset: String) = ClassPathResource("db/changelog/changes/$changeset.sql")

    private fun runScript(script: Resource) = ResourceDatabasePopulator(script).execute(dataSource)

    private fun execute(sql: String) {
        jdbc.sql(sql).update()
    }

    private fun rows(sql: String): List<String> =
        jdbc
            .sql(sql)
            .query(String::class.java)
            .list()
            .filterNotNull()

    private companion object {
        const val SCHEMA = "working_copy_migration_test"
        const val ROLLBACK = "--rollback "
    }
}
