package dev.ktblog.api.migration

import org.springframework.core.io.ByteArrayResource
import org.springframework.core.io.ClassPathResource
import org.springframework.core.io.Resource
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.jdbc.datasource.SingleConnectionDataSource
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator

private const val ROLLBACK = "--rollback "

/** A schema of its own in the test database, to run changesets one by one over sample rows. */
class MigrationSchema(
    private val name: String,
) {
    private val dataSource =
        SingleConnectionDataSource(
            System.getProperty("TEST_DATABASE_URL"),
            System.getenv("TEST_DATABASE_USERNAME"),
            System.getenv("TEST_DATABASE_PASSWORD"),
            true,
        )
    private val jdbc = JdbcClient.create(dataSource)

    fun create() {
        execute("DROP SCHEMA IF EXISTS $name CASCADE")
        execute("CREATE SCHEMA $name")
        execute("SET search_path TO $name")
    }

    fun drop() {
        execute("DROP SCHEMA $name CASCADE")
        dataSource.destroy()
    }

    fun runChangeset(changeset: String) = runScript(changelog(changeset))

    // Liquibase's formatted SQL keeps each rollback statement in a comment.
    fun rollBack(changeset: String) {
        val statements =
            changelog(changeset)
                .getContentAsString(Charsets.UTF_8)
                .lines()
                .filter { it.startsWith(ROLLBACK) }
                .joinToString("\n") { it.removePrefix(ROLLBACK) }
        runScript(ByteArrayResource(statements.toByteArray()))
    }

    fun execute(sql: String) {
        jdbc.sql(sql).update()
    }

    fun rows(sql: String): List<String> =
        jdbc
            .sql(sql)
            .query(String::class.java)
            .list()
            .filterNotNull()

    private fun changelog(changeset: String) = ClassPathResource("db/changelog/changes/$changeset.sql")

    private fun runScript(script: Resource) = ResourceDatabasePopulator(script).execute(dataSource)
}
