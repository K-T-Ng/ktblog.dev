package dev.ktblog.api.service

import dev.ktblog.api.repository.DatabaseProbe
import org.junit.jupiter.api.Test
import org.mockito.Mockito.mock
import org.mockito.Mockito.`when`
import org.springframework.transaction.CannotCreateTransactionException
import kotlin.test.assertEquals

class HealthServiceTest {
    private val databaseProbe = mock(DatabaseProbe::class.java)
    private val healthService = HealthService(databaseProbe)

    @Test
    fun `reports UP when the database is reachable`() {
        assertEquals(HealthReport(HealthStatus.UP, true), healthService.check())
    }

    @Test
    fun `reports DEGRADED when the database is unreachable`() {
        `when`(databaseProbe.ping()).thenThrow(CannotCreateTransactionException("database down"))

        assertEquals(HealthReport(HealthStatus.DEGRADED, false), healthService.check())
    }
}
