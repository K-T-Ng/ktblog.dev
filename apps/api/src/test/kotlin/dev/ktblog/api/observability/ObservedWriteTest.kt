package dev.ktblog.api.observability

import dev.ktblog.api.domain.ProblemCode
import dev.ktblog.api.exception.ApiException
import dev.ktblog.api.service.ObservedWrite
import dev.ktblog.api.service.ObservedWriteAspect
import dev.ktblog.api.service.describeWrite
import io.micrometer.core.instrument.MeterRegistry
import io.micrometer.observation.ObservationRegistry
import io.opentelemetry.api.common.AttributeKey
import io.opentelemetry.api.trace.StatusCode
import io.opentelemetry.sdk.logs.LogRecordProcessor
import io.opentelemetry.sdk.logs.export.SimpleLogRecordProcessor
import io.opentelemetry.sdk.testing.exporter.InMemoryLogRecordExporter
import io.opentelemetry.sdk.testing.exporter.InMemorySpanExporter
import io.opentelemetry.sdk.trace.SpanProcessor
import io.opentelemetry.sdk.trace.data.SpanData
import io.opentelemetry.sdk.trace.export.SimpleSpanProcessor
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.AfterEach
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
import org.springframework.dao.DataIntegrityViolationException
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.transaction.annotation.Transactional
import org.springframework.transaction.support.TransactionTemplate
import java.io.IOException

@SpringBootTest
@Import(ObservedWriteTest.Fixtures::class)
@ExtendWith(OutputCaptureExtension::class)
class ObservedWriteTest(
    @Autowired private val writes: ProbeWrites,
    @Autowired private val jdbc: JdbcTemplate,
    @Autowired private val spanExporter: InMemorySpanExporter,
    @Autowired private val meterRegistry: MeterRegistry,
    @Autowired private val transactions: TransactionTemplate,
    @Autowired private val logExporter: InMemoryLogRecordExporter,
) {
    @TestConfiguration(proxyBeanMethods = false)
    class Fixtures {
        @Bean
        fun inMemorySpanExporter(): InMemorySpanExporter = InMemorySpanExporter.create()

        @Bean
        fun inMemorySpanProcessor(exporter: InMemorySpanExporter): SpanProcessor = SimpleSpanProcessor.create(exporter)

        @Bean
        fun inMemoryLogExporter(): InMemoryLogRecordExporter = InMemoryLogRecordExporter.create()

        @Bean
        fun inMemoryLogProcessor(exporter: InMemoryLogRecordExporter): LogRecordProcessor =
            SimpleLogRecordProcessor.create(exporter)

        @Bean
        fun probeWrites(
            jdbc: JdbcTemplate,
            observations: ObservationRegistry,
        ) = ProbeWrites(jdbc, observations)
    }

    /** A service like any other, writing to a table whose unique constraint is only checked at commit. */
    open class ProbeWrites(
        private val jdbc: JdbcTemplate,
        private val observations: ObservationRegistry,
    ) {
        @ObservedWrite("content.save")
        @Transactional
        open fun save(vararg values: String) {
            observations.describeWrite(contentKind = "post", itemId = 41, revision = 7, userId = 99)
            values.forEach { insert(it) }
        }

        @ObservedWrite("content.lock.renew")
        @Transactional
        open fun renewLock() = Unit

        @ObservedWrite("content.publish")
        @Transactional
        open fun insertThenThrow(failure: Exception) {
            insert("a")
            throw failure
        }

        private fun insert(value: String) = jdbc.update("insert into observed_write_probe (value) values (?)", value)
    }

    @BeforeEach
    fun createProbeTable() {
        jdbc.execute("drop table if exists observed_write_probe")
        jdbc.execute(
            "create table observed_write_probe " +
                "(value text not null, unique (value) deferrable initially deferred)",
        )
        spanExporter.reset()
    }

    @AfterEach
    fun dropProbeTable() = jdbc.execute("drop table observed_write_probe")

    @Test
    fun `a committed write is reported as committed, with the SQL spans below its span`() {
        writes.save("a")

        val spans = spanExporter.finishedSpanItems
        val write = spans.single { it.name == "content.save" }
        assertThat(write.attribute("outcome")).isEqualTo("committed")
        assertThat(write.attribute("content.kind")).isEqualTo("post")
        assertThat(write.attribute("content.item_id")).isEqualTo("41")
        assertThat(write.attribute("content.revision")).isEqualTo("7")
        assertThat(write.attribute("user.id")).isEqualTo("99")
        val insert =
            spans.single { span ->
                span.attributes
                    .asMap()
                    .values
                    .any { "insert into" in it.toString() }
            }
        assertThat(ancestorIds(insert, spans)).contains(write.spanId)
        assertThat(rows()).isEqualTo(1)
    }

    @Test
    fun `a commit that fails is reported as rolled_back and marks the span as an error`(output: CapturedOutput) {
        assertThatThrownBy { writes.save(SECRET, SECRET) }.isInstanceOf(DataIntegrityViolationException::class.java)

        val write = writeSpan("content.save")
        assertThat(write.attribute("outcome")).isEqualTo("rolled_back")
        assertThat(write.status.statusCode).isEqualTo(StatusCode.ERROR)
        assertThat(rows()).isZero()
        assertThat(spanExporter.finishedSpanItems.toString()).doesNotContain(SECRET)
        assertThat(output.all).doesNotContain(SECRET)
    }

    @ParameterizedTest
    @CsvSource("CONFLICT, conflict", "NOT_FOUND, rejected", "UNPROCESSABLE_CONTENT, rejected")
    fun `an expected failure rolls back and is not an error`(
        status: HttpStatus,
        outcome: String,
    ) {
        val failure = object : ApiException(status, "expected", ProblemCode.ACTION_NOT_ALLOWED) {}

        assertThatThrownBy { writes.insertThenThrow(failure) }.isSameAs(failure)

        val write = writeSpan("content.publish")
        assertThat(write.attribute("outcome")).isEqualTo(outcome)
        assertThat(write.status.statusCode).isNotEqualTo(StatusCode.ERROR)
        assertThat(rows()).isZero()
    }

    @Test
    fun `a checked exception rolls back`() {
        val failure = IOException("disk")

        assertThatThrownBy { writes.insertThenThrow(failure) }.isSameAs(failure)

        assertThat(writeSpan("content.publish").attribute("outcome")).isEqualTo("rolled_back")
        assertThat(rows()).isZero()
    }

    @Test
    fun `a write inside a running transaction is refused before it does anything`() {
        assertThatThrownBy { transactions.executeWithoutResult { writes.save("a") } }
            .isInstanceOf(IllegalStateException::class.java)
            .hasMessageContaining("content.save")

        assertThat(rows()).isZero()
        assertThat(spanExporter.finishedSpanItems.map { it.name }).doesNotContain("content.save")
    }

    @Test
    fun `each operation writes one log line with the item id, outcome and trace id`(output: CapturedOutput) {
        writes.save("a")
        assertThatThrownBy {
            writes.insertThenThrow(
                object : ApiException(HttpStatus.CONFLICT, "expected", ProblemCode.ACTION_NOT_ALLOWED) {},
            )
        }.isInstanceOf(ApiException::class.java)
        assertThatThrownBy { writes.save("b", "b") }.isInstanceOf(DataIntegrityViolationException::class.java)

        val lines = output.all.lines().filter { ObservedWriteAspect::class.java.name in it }
        assertThat(lines).hasSize(3)
        val (committed, conflict, rolledBack) = lines
        val traceIds = spanExporter.finishedSpanItems.filter { it.name.startsWith("content.") }.map { it.traceId }
        assertThat(committed)
            .contains("\"level\":\"INFO\"", "\"outcome\":\"committed\"", "41", "\"traceId\":\"${traceIds[0]}\"")
        assertThat(conflict)
            .contains("\"level\":\"WARN\"", "\"outcome\":\"conflict\"", "\"traceId\":\"${traceIds[1]}\"")
        assertThat(rolledBack)
            .contains("\"level\":\"ERROR\"", "\"outcome\":\"rolled_back\"", "\"traceId\":\"${traceIds[2]}\"")
    }

    @Test
    fun `the exported log record carries the item id, outcome and trace id`() {
        writes.save("a")

        val record = logExporter.finishedLogRecordItems.last { it.bodyValue?.asString() == "content.save committed" }
        assertThat(record.attributes.asMap().map { (key, value) -> key.key to value.toString() })
            .contains("content.item_id" to "41", "outcome" to "committed")
        assertThat(record.spanContext.traceId).isEqualTo(writeSpan("content.save").traceId)
    }

    @Test
    fun `a successful lock renewal writes no log`(output: CapturedOutput) {
        writes.renewLock()

        assertThat(writeSpan("content.lock.renew").attribute("outcome")).isEqualTo("committed")
        assertThat(output.all).doesNotContain(ObservedWriteAspect::class.java.name)
    }

    @Test
    fun `write metrics carry the outcome and content kind but no ids`() {
        writes.save("a")

        val tags =
            meterRegistry
                .find("content.save")
                .tag("outcome", "committed")
                .tag("content.kind", "post")
                .timers()
                .flatMap { timer -> timer.id.tags.map { it.key } }
        assertThat(tags).isNotEmpty.doesNotContain("content.item_id", "content.revision", "user.id")
    }

    private fun writeSpan(name: String) = spanExporter.finishedSpanItems.single { it.name == name }

    private fun rows() = jdbc.queryForObject("select count(*) from observed_write_probe", Int::class.java)

    private fun SpanData.attribute(key: String) = attributes.get(AttributeKey.stringKey(key))

    private fun ancestorIds(
        span: SpanData,
        spans: List<SpanData>,
    ): List<String> {
        val parent = spans.firstOrNull { it.spanId == span.parentSpanId } ?: return emptyList()
        return listOf(parent.spanId) + ancestorIds(parent, spans)
    }

    private companion object {
        const val SECRET = "unpublished-body-text"
    }
}
