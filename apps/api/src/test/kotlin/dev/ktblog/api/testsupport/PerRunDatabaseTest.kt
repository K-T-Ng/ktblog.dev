package dev.ktblog.api.testsupport

import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.Test

class PerRunDatabaseTest {
    @Test
    fun `the URL of a run keeps the server and the parameters and names its own database`() {
        val url = databaseUrl("jdbc:postgresql://db:5432/test?sslmode=disable", "own")

        assertThat(url).isEqualTo("jdbc:postgresql://db:5432/own?sslmode=disable")
    }

    @Test
    fun `a URL whose database cannot be replaced fails instead of leaving the run on the shared one`() {
        listOf("jdbc:postgresql://db:5432", "jdbc:postgresql:test").forEach { url ->
            assertThatThrownBy { databaseUrl(url, "own") }.hasMessageContaining("TEST_DATABASE_URL")
        }
    }
}
