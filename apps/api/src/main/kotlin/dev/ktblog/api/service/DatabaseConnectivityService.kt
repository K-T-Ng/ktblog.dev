package dev.ktblog.api.service

import dev.ktblog.api.repository.DatabaseProbe
import io.micrometer.observation.ObservationRegistry
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

@Service
class DatabaseConnectivityService(
    private val databaseProbe: DatabaseProbe,
    private val observationRegistry: ObservationRegistry,
) {
    /** Throws when the database cannot be reached; callers decide how to degrade. */
    @Transactional(readOnly = true)
    fun verifyReachable() {
        observationRegistry.observeOperation("database.ping") { databaseProbe.ping() }
    }
}
