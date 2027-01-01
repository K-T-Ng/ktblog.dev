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
        val ownUrl = databaseUrl(url, database)
        runOnServer("CREATE DATABASE $database")
        name = database
        System.setProperty(URL_VARIABLE, ownUrl)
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
}

private val DATABASE_IN_URL = Regex("^(jdbc:postgresql://[^/]*/)[^?]*")

/** [url] with [database] in place of the database it names. */
internal fun databaseUrl(
    url: String,
    database: String,
): String {
    require(DATABASE_IN_URL.containsMatchIn(url)) {
        "$URL_VARIABLE must look like jdbc:postgresql://host:port/database"
    }
    return url.replace(DATABASE_IN_URL, "$1$database")
}
