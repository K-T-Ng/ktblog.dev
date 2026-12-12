package dev.ktblog.api.service

import dev.ktblog.api.repository.DatabaseProbe
import org.springframework.dao.DataAccessException
import org.springframework.stereotype.Service
import org.springframework.transaction.TransactionException

enum class HealthStatus { UP, DEGRADED }

data class HealthReport(
    val status: HealthStatus,
    val databaseReachable: Boolean,
)

@Service
class HealthService(
    private val databaseProbe: DatabaseProbe,
) {
    // Not @Transactional: with an unreachable database, opening the transaction would throw
    // before this method could answer DEGRADED. The probe owns its own read-only transaction.
    fun check(): HealthReport {
        val databaseReachable = isDatabaseReachable()
        val status = if (databaseReachable) HealthStatus.UP else HealthStatus.DEGRADED
        return HealthReport(status, databaseReachable)
    }

    private fun isDatabaseReachable(): Boolean =
        try {
            databaseProbe.ping()
            true
        } catch (_: DataAccessException) {
            false
        } catch (_: TransactionException) {
            false
        }
}
