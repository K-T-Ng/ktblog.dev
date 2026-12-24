package dev.ktblog.api.migration

import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import kotlin.test.assertEquals

/** Runs 0010 after the earlier changesets that it builds on, in a schema of its own. */
class AboutMigrationTest {
    private val database = MigrationSchema("about_migration_test")

    @BeforeEach
    fun migrate() {
        database.create()
        listOf("0002-create-posts", "0008-separate-post-working-copies", "0010-create-about")
            .forEach(database::runChangeset)
    }

    @AfterEach
    fun cleanUp() = database.drop()

    @Test
    fun `the About page starts with today's text, already published`() {
        val expected =
            "about|" +
                "Hi, I'm K-T-Ng, a backend engineer who writes about software and builds side projects. " +
                "This blog is one of them.\n\nThis is placeholder copy; the real content will come later.|" +
                """[{"name": "backend", "items": ["Kotlin", "Spring Boot", "PostgreSQL"]}, """ +
                """{"name": "frontend", "items": ["Next.js", "TypeScript", "Tailwind CSS"]}, """ +
                """{"name": "ops", "items": ["OpenTelemetry", "Docker", "Caddy"]}]"""

        listOf("about_draft", "about_page").forEach { table ->
            assertEquals(
                listOf(expected),
                database.rows(
                    "SELECT concat_ws('|', c.kind, a.body, a.stack) FROM $table a " +
                        "JOIN content_items c ON c.id = a.item_id",
                ),
            )
        }
    }

    @Test
    fun `rolling back removes the About page`() {
        database.rollBack("0010-create-about")

        assertEquals(listOf("0"), database.rows("SELECT count(*) FROM content_items WHERE kind = 'about'"))
        assertEquals(listOf("t"), database.rows("SELECT to_regclass('about_draft') IS NULL"))
    }
}
