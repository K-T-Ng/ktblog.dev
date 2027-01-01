package dev.ktblog.api.testsupport

import org.junit.platform.launcher.LauncherSession
import org.junit.platform.launcher.LauncherSessionListener
import java.sql.DriverManager
import java.util.UUID

private const val URL_VARIABLE = "TEST_DATABASE_URL"

/**
 * Gives each test JVM an empty database of its own on the server of `TEST_DATABASE_URL`, so that two runs cannot
 * delete or lock each other's rows. The system property of the same name takes the URL to it: Spring placeholders
 * read system properties before the environment.
 */
class PerRunDatabase : LauncherSessionListener {
    private var name: String? = null

    override fun launcherSessionOpened(session: LauncherSession) {
        val url = System.getenv(URL_VARIABLE) ?: return
        val database = "ktblog_test_" + UUID.randomUUID().toString().replace("-", "")
        runOnServer("CREATE DATABASE $database")
        name = database
        System.setProperty(URL_VARIABLE, url.replace(DATABASE_IN_URL, "$1$database"))
    }

    override fun launcherSessionClosed(session: LauncherSession) {
        // FORCE, because Spring closes the connection pools of its cached contexts only when the JVM exits.
        name?.let { runOnServer("DROP DATABASE $it WITH (FORCE)") }
    }

    private fun runOnServer(sql: String) {
        DriverManager
            .getConnection(
                System.getenv(URL_VARIABLE),
                System.getenv("TEST_DATABASE_USERNAME"),
                System.getenv("TEST_DATABASE_PASSWORD"),
            ).use { connection -> connection.createStatement().use { it.execute(sql) } }
    }

    private companion object {
        val DATABASE_IN_URL = Regex("^(jdbc:postgresql://[^/]*/)[^?]*")
    }
}
