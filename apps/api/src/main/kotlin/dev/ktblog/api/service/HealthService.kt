package dev.ktblog.api.service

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
    private val databaseConnectivityService: DatabaseConnectivityService,
) {
    // Not @Transactional: with an unreachable database, opening the transaction would throw
    // before this method could answer DEGRADED. DatabaseConnectivityService owns the read-only transaction.
    fun check(): HealthReport {
        val databaseReachable = isDatabaseReachable()
        val status = if (databaseReachable) HealthStatus.UP else HealthStatus.DEGRADED
        return HealthReport(status, databaseReachable)
    }

    private fun isDatabaseReachable(): Boolean =
        try {
            databaseConnectivityService.verifyReachable()
            true
        } catch (_: DataAccessException) {
            false
        } catch (_: TransactionException) {
            false
        }
}
