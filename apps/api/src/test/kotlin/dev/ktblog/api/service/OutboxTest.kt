package dev.ktblog.api.service

import dev.ktblog.api.repository.OutboxEventRepository
import dev.ktblog.api.testsupport.InMemoryTelemetry
import dev.ktblog.api.testsupport.attribute
import io.micrometer.observation.ObservationRegistry
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.assertj.core.api.Assertions.within
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.extension.ExtendWith
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.CsvSource
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.context.TestConfiguration
import org.springframework.boot.test.system.CapturedOutput
import org.springframework.boot.test.system.OutputCaptureExtension
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Import
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.transaction.support.TransactionSynchronizationManager
import org.springframework.transaction.support.TransactionTemplate
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper
import java.io.IOException
import java.time.Duration
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit

@SpringBootTest
@Import(InMemoryTelemetry::class, OutboxTest.Fixtures::class)
@ExtendWith(OutputCaptureExtension::class)
class OutboxTest(
    @Autowired private val outbox: Outbox,
    @Autowired private val consumer: OutboxConsumer,
    @Autowired private val handler: FakeHandler,
    @Autowired private val transactions: TransactionTemplate,
    @Autowired private val jdbc: JdbcTemplate,
    @Autowired private val repository: OutboxEventRepository,
) {
    @TestConfiguration(proxyBeanMethods = false)
    class Fixtures {
        @Bean
        fun fakeHandler() = FakeHandler()
    }

    class FakeHandler : OutboxHandler {
        override val types = setOf(TYPE)
        val received = mutableListOf<JsonNode>()
        var answer: () -> Delivery = { Delivery.Delivered }

        override fun deliver(
            type: String,
            payload: JsonNode,
        ): Delivery {
            received.add(payload)
            return answer()
        }
    }

    @BeforeEach
    fun emptyOutbox() {
        jdbc.execute("delete from outbox_events")
        handler.received.clear()
        handler.answer = { Delivery.Delivered }
    }

    @Test
    fun `a committed event is handed to its handler once and then deleted`() {
        append(41)

        consumer.deliverDue()
        consumer.deliverDue()

        assertThat(received()).containsExactly(41L)
        assertThat(events()).isZero()
    }

    @Test
    fun `a rolled-back transaction leaves no event`() {
        transactions.executeWithoutResult {
            outbox.append(TYPE, mapOf("commentId" to 41))
            it.setRollbackOnly()
        }

        consumer.deliverDue()

        assertThat(handler.received).isEmpty()
        assertThat(events()).isZero()
    }

    @Test
    fun `an event cannot be appended outside a transaction`() {
        assertThatThrownBy { outbox.append(TYPE, mapOf("commentId" to 41)) }
            .isInstanceOf(IllegalStateException::class.java)
    }

    @Test
    fun `no transaction is open during delivery, and the claim is already committed`() {
        append(41)
        var transactionOpen = true
        var dueIn = 0.0
        handler.answer = {
            transactionOpen = TransactionSynchronizationManager.isActualTransactionActive()
            // NOWAIT fails if the claim still held the row.
            dueIn = secondsUntilDue("for update nowait")
            Delivery.Delivered
        }

        consumer.deliverDue()

        assertThat(transactionOpen).isFalse()
        assertThat(dueIn).isCloseTo(60.0, within(5.0))
    }

    @Test
    fun `at most 10 events are taken at a time, the longest due first`() {
        (1L..12L).forEach(::append)

        consumer.deliverDue()
        assertThat(received()).containsExactlyElementsOf(1L..10L)

        consumer.deliverDue()
        assertThat(received()).containsExactlyElementsOf(1L..12L)
    }

    @Test
    fun `still at most 10 are taken when the statistics are from a nearly empty outbox`() {
        append(1)
        // The planner then expects one row, and may run a subquery once for each row it updates.
        jdbc.execute("vacuum analyze outbox_events")
        (2L..41L).forEach(::append)

        consumer.deliverDue()

        assertThat(received()).containsExactlyElementsOf(1L..10L)
    }

    @Test
    fun `an event another consumer is claiming is passed over`() {
        append(41)
        append(42)

        transactions.executeWithoutResult {
            jdbc.queryForList("select id from outbox_events order by id limit 1 for update")
            CompletableFuture.runAsync { consumer.deliverDue() }.get(10, TimeUnit.SECONDS)
        }

        assertThat(received()).containsExactly(42L)
    }

    @ParameterizedTest
    @CsvSource("0, 1", "1, 2", "2, 4", "5, 32", "6, 60", "40, 60")
    fun `a failed attempt is repeated after 1, 2, 4 and at most 60 minutes`(
        earlierAttempts: Int,
        minutes: Int,
    ) {
        append(41)
        jdbc.update("update outbox_events set attempts = ?", earlierAttempts)
        handler.answer = { Delivery.Failed("status 500") }

        consumer.deliverDue()

        assertThat(secondsUntilDue()).isCloseTo(minutes * 60.0, within(5.0))
        assertThat(attempts()).isEqualTo(earlierAttempts + 1)
    }

    @Test
    fun `a failed event is delivered again once it is due`() {
        append(41)
        handler.answer = { Delivery.Failed("status 500") }
        consumer.deliverDue()
        handler.answer = { Delivery.Delivered }

        consumer.deliverDue()
        assertThat(received()).containsExactly(41L)

        makeDue()
        consumer.deliverDue()
        assertThat(received()).containsExactly(41L, 41L)
        assertThat(events()).isZero()
    }

    @Test
    fun `a handler that throws has failed, and the events after it are still delivered`() {
        append(41)
        append(42)
        handler.answer = {
            check(handler.received.size > 1) { "boom" }
            Delivery.Delivered
        }

        consumer.deliverDue()

        assertThat(received()).containsExactly(41L, 42L)
        assertThat(events()).isEqualTo(1)
        assertThat(attempts()).isEqualTo(1)
    }

    @Test
    fun `an Error is a failed attempt like any other, and its message is never logged`(output: CapturedOutput) {
        append(41)
        append(42)
        handler.answer = {
            if (handler.received.size == 1) TODO(SECRET)
            Delivery.Delivered
        }

        consumer.deliverDue()

        assertThat(received()).containsExactly(41L, 42L)
        assertThat(attempts()).isEqualTo(1)
        assertThat(output).contains("NotImplementedError").doesNotContain(SECRET)
    }

    @Test
    fun `two handlers for one type are refused`() {
        assertThatThrownBy {
            OutboxConsumer(
                repository,
                transactions,
                JsonMapper(),
                ObservationRegistry.NOOP,
                listOf(FakeHandler(), FakeHandler()),
            )
        }.isInstanceOf(IllegalStateException::class.java)
            .hasMessageContaining(TYPE)
    }

    @Test
    fun `an event without a handler is kept for another attempt`() {
        transactions.executeWithoutResult { outbox.append("test.unknown", mapOf("commentId" to 41)) }

        consumer.deliverDue()

        assertThat(attempts()).isEqualTo(1)
    }

    @ParameterizedTest
    @CsvSource("600, 600", "5, 60")
    fun `the next attempt waits as long as the receiver asks, if that is longer`(
        asked: Long,
        expected: Long,
    ) {
        append(41)
        handler.answer = { Delivery.Failed("status 429", Duration.ofSeconds(asked)) }

        consumer.deliverDue()

        assertThat(secondsUntilDue()).isCloseTo(expected.toDouble(), within(5.0))
    }

    @Test
    fun `the last attempt is made 24 hours after the event, not later`() {
        append(41)
        age("23 hours 50 minutes")
        jdbc.update("update outbox_events set attempts = 20")
        handler.answer = { Delivery.Failed("status 500") }

        consumer.deliverDue()

        assertThat(secondsUntilDue()).isCloseTo(600.0, within(5.0))
    }

    @Test
    fun `an event that still fails after 24 hours is given up, kept and logged as an error`(output: CapturedOutput) {
        append(41)
        age("24 hours")
        handler.answer = { Delivery.Failed("status 500") }

        consumer.deliverDue()
        makeDue()
        consumer.deliverDue()

        assertThat(received()).containsExactly(41L)
        assertThat(jdbc.queryForObject("select failed_at is not null from outbox_events", Boolean::class.java)).isTrue()
        assertThat(output.lines().single { "outbox.deliver failed" in it })
            .contains("\"level\":\"ERROR\"", "status 500", TYPE)
    }

    @Test
    fun `the message of a handler's exception is never logged`(output: CapturedOutput) {
        append(41)
        handler.answer = { throw IOException("POST https://example.test/$SECRET") }

        consumer.deliverDue()

        assertThat(output).contains("IOException").doesNotContain(SECRET)
    }

    @Test
    fun `an event whose delivery never reported back is delivered again after a minute`() {
        append(41)
        // A process that dies after the claim leaves nothing but the claim.
        transactions.executeWithoutResult { repository.claimDue() }

        consumer.deliverDue()
        assertThat(handler.received).isEmpty()
        assertThat(secondsUntilDue()).isCloseTo(60.0, within(5.0))

        makeDue()
        consumer.deliverDue()

        assertThat(received()).containsExactly(41L)
        assertThat(events()).isZero()
    }

    @Test
    fun `a wait the receiver asks for may go past 24 hours`() {
        append(41)
        age("23 hours 50 minutes")
        handler.answer = { Delivery.Failed("status 429", Duration.ofHours(1)) }

        consumer.deliverDue()

        assertThat(secondsUntilDue()).isCloseTo(3600.0, within(5.0))
    }

    @ParameterizedTest
    @CsvSource(
        "delivered, 0 seconds",
        "skipped, 0 seconds",
        "retried, 0 seconds",
        "failed, 25 hours",
    )
    fun `every delivery is observed with its type and outcome`(
        outcome: String,
        age: String,
    ) {
        append(41)
        age(age)
        handler.answer = {
            when (outcome) {
                "delivered" -> Delivery.Delivered
                "skipped" -> Delivery.Skipped
                else -> Delivery.Failed("status 500")
            }
        }
        InMemoryTelemetry.spans.reset()

        consumer.deliverDue()

        val span = InMemoryTelemetry.spans.finishedSpanItems.single { it.name == "outbox.deliver" }
        assertThat(span.attribute("type")).isEqualTo(TYPE)
        assertThat(span.attribute("outcome")).isEqualTo(outcome)
        assertThat(events()).isEqualTo(if (outcome == "delivered" || outcome == "skipped") 0 else 1)
    }

    private fun received() = handler.received.map { it.get("commentId").asLong() }

    private fun append(commentId: Long) =
        transactions.executeWithoutResult { outbox.append(TYPE, mapOf("commentId" to commentId)) }

    private fun attempts() = jdbc.queryForObject("select attempts from outbox_events", Int::class.java)

    private fun secondsUntilDue(locking: String = "") =
        checkNotNull(
            jdbc.queryForObject(
                "select extract(epoch from next_attempt_at - clock_timestamp()) from outbox_events $locking",
                Double::class.java,
            ),
        )

    // Time passes in the database, whose clock the outbox goes by.
    private fun makeDue() = jdbc.update("update outbox_events set next_attempt_at = now()")

    private fun age(interval: String) =
        jdbc.update("update outbox_events set created_at = now() - cast(? as interval)", interval)

    private fun events() = jdbc.queryForObject("select count(*) from outbox_events", Int::class.java)

    private companion object {
        const val TYPE = "test.happened"
        const val SECRET = "webhook-secret-token"
    }
}
