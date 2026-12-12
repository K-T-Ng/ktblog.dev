package dev.ktblog.api.service

import dev.ktblog.api.dto.HealthReport
import dev.ktblog.api.dto.HealthStatus
import org.junit.jupiter.api.Test
import org.mockito.Mockito.mock
import org.mockito.Mockito.`when`
import org.springframework.transaction.CannotCreateTransactionException
import kotlin.test.assertEquals

class HealthServiceTest {
    private val databaseConnectivityService = mock(DatabaseConnectivityService::class.java)
    private val healthService = HealthService(databaseConnectivityService)

    @Test
    fun `reports UP when the database is reachable`() {
        assertEquals(HealthReport(HealthStatus.UP, true), healthService.check())
    }

    @Test
    fun `reports DEGRADED when the database is unreachable`() {
        `when`(
            databaseConnectivityService.verifyReachable(),
        ).thenThrow(CannotCreateTransactionException("database down"))

        assertEquals(HealthReport(HealthStatus.DEGRADED, false), healthService.check())
    }
}
