package dev.ktblog.api.service

import dev.ktblog.api.dto.HealthReport
import dev.ktblog.api.dto.HealthStatus
import dev.ktblog.api.repository.DatabaseProbe
import io.micrometer.observation.ObservationRegistry
import io.micrometer.observation.tck.TestObservationRegistry
import io.micrometer.observation.tck.TestObservationRegistryAssert.assertThat
import org.junit.jupiter.api.Test
import org.mockito.Mockito.mock
import org.springframework.context.annotation.AnnotationConfigApplicationContext
import org.springframework.context.annotation.EnableAspectJAutoProxy
import org.springframework.jdbc.datasource.DataSourceTransactionManager
import org.springframework.jdbc.datasource.DriverManagerDataSource
import org.springframework.transaction.CannotCreateTransactionException
import org.springframework.transaction.annotation.EnableTransactionManagement
import java.util.function.Supplier
import kotlin.test.assertEquals

// A context without Boot or a pool: only the transaction and aspect proxies, over a database nothing listens on.
class DatabaseConnectivityServiceTest {
    @EnableTransactionManagement
    @EnableAspectJAutoProxy(proxyTargetClass = true)
    private class Proxies

    private val observations = TestObservationRegistry.create()

    @Test
    fun `an unreachable database is recorded as a failed ping, and health reports DEGRADED`() {
        context().use {
            val health = HealthService(it.getBean(DatabaseConnectivityService::class.java)).check()

            assertEquals(HealthReport(HealthStatus.DEGRADED, false), health)
        }

        assertThat(observations)
            .hasSingleObservationThat()
            .hasNameEqualTo("database.ping")
            .hasBeenStopped()
            .assertThatError()
            .isInstanceOf(CannotCreateTransactionException::class.java)
    }

    private fun context() =
        AnnotationConfigApplicationContext().apply {
            val unreachable = DriverManagerDataSource("jdbc:postgresql://localhost:1/unreachable", "none", "none")
            register(Proxies::class.java, ObservedReadAspect::class.java, DatabaseConnectivityService::class.java)
            registerBean(ObservationRegistry::class.java, Supplier { observations })
            registerBean(DatabaseProbe::class.java, Supplier { mock(DatabaseProbe::class.java) })
            registerBean(
                DataSourceTransactionManager::class.java,
                Supplier { DataSourceTransactionManager(unreachable) },
            )
            refresh()
        }
}
