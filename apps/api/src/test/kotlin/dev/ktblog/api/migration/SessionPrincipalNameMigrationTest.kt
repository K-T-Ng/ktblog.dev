package dev.ktblog.api.migration

import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import kotlin.test.assertEquals

/** Runs 0016 over sessions stored by the release before it, in a schema of its own. */
class SessionPrincipalNameMigrationTest {
    private val database = MigrationSchema("session_principal_name_migration_test")

    @BeforeEach
    fun migrate() {
        database.create()
        database.runChangeset("0006-create-spring-session")
    }

    @AfterEach
    fun cleanUp() = database.drop()

    @Test
    fun `sessions stored before are indexed by the user id`() {
        // The principal name was the text form of SignedInUser; a session nobody signed in to has none.
        val stored =
            listOf(
                "'SignedInUser(userId=7, provider=GITHUB, admin=false)'",
                "'SignedInUser(userId=1234567, provider=GOOGLE, admin=true)'",
                "NULL",
            )
        stored.forEachIndexed { index, principalName ->
            database.execute(
                """
                INSERT INTO spring_session (primary_id, session_id, creation_time, last_access_time,
                    max_inactive_interval, expiry_time, principal_name)
                VALUES ('$index', '$index', 0, 0, 0, 0, $principalName)
                """,
            )
        }

        database.runChangeset("0016-index-sessions-by-user-id")

        assertEquals(
            listOf("7", "1234567", "none"),
            database.rows("SELECT coalesce(principal_name, 'none') FROM spring_session ORDER BY primary_id"),
        )
    }
}
