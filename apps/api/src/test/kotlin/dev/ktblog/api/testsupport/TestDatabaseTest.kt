package dev.ktblog.api.testsupport

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.jdbc.core.simple.JdbcClient

@SpringBootTest
class TestDatabaseTest(
    @Autowired private val jdbc: JdbcClient,
) {
    @Test
    fun `tests run in a database of their own, not the one other runs share`() {
        val database = jdbc.sql("SELECT current_database()").query(String::class.java).single()

        assertThat(System.getenv("TEST_DATABASE_URL").substringBefore('?')).doesNotEndWith("/$database")
    }
}
