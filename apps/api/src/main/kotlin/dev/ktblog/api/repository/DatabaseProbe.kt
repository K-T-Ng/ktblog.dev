package dev.ktblog.api.repository

import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Repository

@Repository
class DatabaseProbe(
    private val jdbcTemplate: JdbcTemplate,
) {
    fun ping() {
        jdbcTemplate.queryForObject("SELECT 1", Int::class.java)
    }
}
