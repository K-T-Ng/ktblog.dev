package dev.ktblog.api.service

import dev.ktblog.api.repository.DatabaseProbe
import io.micrometer.observation.tck.TestObservationRegistry
import io.micrometer.observation.tck.TestObservationRegistryAssert.assertThat
import org.junit.jupiter.api.Test
import org.mockito.Mockito.mock

// No Spring context: each distinct one holds its own connection pool on the shared test database.
class DatabaseConnectivityServiceTest {
    private val observations = TestObservationRegistry.create()

    @Test
    fun `verifying reachability is observed`() {
        DatabaseConnectivityService(mock(DatabaseProbe::class.java), observations).verifyReachable()

        assertThat(observations).hasObservationWithNameEqualTo("database.ping")
    }
}
