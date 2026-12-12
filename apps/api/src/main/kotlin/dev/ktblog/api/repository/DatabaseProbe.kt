package dev.ktblog.api.repository

import org.springframework.dao.DataAccessException
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Repository

@Repository
class DatabaseProbe(
    private val jdbcTemplate: JdbcTemplate,
) {
    fun isReachable(): Boolean =
        try {
            jdbcTemplate.queryForObject("SELECT 1", Int::class.java) == 1
        } catch (_: DataAccessException) {
            false
        }
}
