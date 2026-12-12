package dev.ktblog.api.service

import dev.ktblog.api.repository.DatabaseProbe
import org.springframework.stereotype.Service

enum class HealthStatus { UP, DEGRADED }

data class HealthReport(
    val status: HealthStatus,
    val databaseReachable: Boolean,
)

@Service
class HealthService(
    private val databaseProbe: DatabaseProbe,
) {
    fun check(): HealthReport {
        val databaseReachable = databaseProbe.isReachable()
        val status = if (databaseReachable) HealthStatus.UP else HealthStatus.DEGRADED
        return HealthReport(status, databaseReachable)
    }
}
