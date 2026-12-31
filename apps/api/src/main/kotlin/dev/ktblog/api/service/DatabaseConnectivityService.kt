package dev.ktblog.api.service

import dev.ktblog.api.repository.DatabaseProbe
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

@Service
class DatabaseConnectivityService(
    private val databaseProbe: DatabaseProbe,
) {
    /** Throws when the database cannot be reached; callers decide how to degrade. */
    @ObservedRead("database.ping")
    @Transactional(readOnly = true)
    fun verifyReachable() {
        databaseProbe.ping()
    }
}
