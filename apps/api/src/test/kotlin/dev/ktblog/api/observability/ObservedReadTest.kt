package dev.ktblog.api.observability

import dev.ktblog.api.domain.ProblemCode
import dev.ktblog.api.exception.ApiException
import dev.ktblog.api.service.ObservedRead
import dev.ktblog.api.service.ObservedReadAspect
import io.micrometer.observation.ObservationRegistry
import io.micrometer.observation.tck.TestObservationRegistry
import io.micrometer.observation.tck.TestObservationRegistryAssert.assertThat
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.EnumSource
import org.springframework.context.annotation.AnnotationConfigApplicationContext
import org.springframework.context.annotation.EnableAspectJAutoProxy
import org.springframework.http.HttpStatus
import org.springframework.transaction.PlatformTransactionManager
import org.springframework.transaction.TransactionDefinition
import org.springframework.transaction.TransactionStatus
import org.springframework.transaction.annotation.EnableTransactionManagement
import org.springframework.transaction.annotation.Transactional
import org.springframework.transaction.support.SimpleTransactionStatus
import org.springframework.transaction.support.TransactionSynchronizationManager
import java.util.function.Supplier

class ObservedReadTest {
    @EnableTransactionManagement
    @EnableAspectJAutoProxy(proxyTargetClass = true)
    private class Proxies

    open class ProbeReads {
        @ObservedRead("probe.get")
        @Transactional(readOnly = true)
        open fun get(failure: Exception? = null) {
            failure?.let { throw it }
        }
    }

    /** Notes which observation is current when the transaction begins and ends. */
    private class RecordingTransactions(
        private val observations: ObservationRegistry,
    ) : PlatformTransactionManager {
        val events = mutableListOf<String>()

        override fun getTransaction(definition: TransactionDefinition?): TransactionStatus {
            note("begin")
            return SimpleTransactionStatus()
        }

        override fun commit(status: TransactionStatus) = note("commit")

        override fun rollback(status: TransactionStatus) = note("rollback")

        private fun note(event: String) {
            events += "$event in ${observations.currentObservation?.contextView?.name}"
        }
    }

    private val observations = TestObservationRegistry.create()
    private val transactions = RecordingTransactions(observations)
    private val context =
        AnnotationConfigApplicationContext().apply {
            register(Proxies::class.java, ObservedReadAspect::class.java, ProbeReads::class.java)
            registerBean(ObservationRegistry::class.java, Supplier { observations })
            registerBean(PlatformTransactionManager::class.java, Supplier { transactions })
            refresh()
        }
    private val reads = context.getBean(ProbeReads::class.java)

    @AfterEach
    fun closeContext() = context.close()

    @Test
    fun `the observation surrounds the whole transaction`() {
        reads.get()

        assertThat(transactions.events).containsExactly("begin in probe.get", "commit in probe.get")
        assertThat(observations)
            .hasSingleObservationThat()
            .hasNameEqualTo("probe.get")
            .hasBeenStopped()
            .doesNotHaveError()
    }

    @ParameterizedTest
    @EnumSource(names = ["UNAUTHORIZED", "NOT_FOUND", "CONFLICT"])
    fun `an expected 4xx is not an error`(status: HttpStatus) {
        val failure = failureWith(status)

        assertThatThrownBy { reads.get(failure) }.isSameAs(failure)

        assertThat(observations).hasSingleObservationThat().hasBeenStopped().doesNotHaveError()
    }

    @Test
    fun `an unexpected failure is an error`() {
        val failure = IllegalStateException("boom")

        assertThatThrownBy { reads.get(failure) }.isSameAs(failure)

        assertThat(observations).hasSingleObservationThat().hasBeenStopped().hasError(failure)
    }

    @Test
    fun `a 5xx ApiException is an error`() {
        val failure = failureWith(HttpStatus.SERVICE_UNAVAILABLE)

        assertThatThrownBy { reads.get(failure) }.isSameAs(failure)

        assertThat(observations).hasSingleObservationThat().hasBeenStopped().hasError(failure)
    }

    @Test
    fun `a read inside a running transaction is refused`() {
        TransactionSynchronizationManager.setActualTransactionActive(true)
        try {
            assertThatThrownBy { reads.get() }
                .isInstanceOf(IllegalStateException::class.java)
                .hasMessageContaining("probe.get")
        } finally {
            TransactionSynchronizationManager.setActualTransactionActive(false)
        }

        assertThat(transactions.events).isEmpty()
    }

    private fun failureWith(status: HttpStatus) =
        object : ApiException(status, "expected", ProblemCode.ACTION_NOT_ALLOWED) {}
}
