package dev.ktblog.api.repository

import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Transactional

@Repository
class DatabaseProbe(
    private val jdbcTemplate: JdbcTemplate,
) {
    /** Throws when the database cannot be reached; callers decide how to degrade. */
    @Transactional(readOnly = true)
    fun ping() {
        jdbcTemplate.queryForObject("SELECT 1", Int::class.java)
    }
}
