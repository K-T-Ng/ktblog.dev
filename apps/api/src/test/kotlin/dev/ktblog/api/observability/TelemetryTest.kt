package dev.ktblog.api.observability

import io.micrometer.core.instrument.MeterRegistry
import io.micrometer.tracing.Tracer
import io.opentelemetry.sdk.logs.LogRecordProcessor
import io.opentelemetry.sdk.logs.export.SimpleLogRecordProcessor
import io.opentelemetry.sdk.testing.exporter.InMemoryLogRecordExporter
import io.opentelemetry.sdk.testing.exporter.InMemorySpanExporter
import io.opentelemetry.sdk.trace.SpanProcessor
import io.opentelemetry.sdk.trace.data.SpanData
import io.opentelemetry.sdk.trace.export.SimpleSpanProcessor
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.extension.ExtendWith
import org.slf4j.LoggerFactory
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.context.TestConfiguration
import org.springframework.boot.test.system.CapturedOutput
import org.springframework.boot.test.system.OutputCaptureExtension
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Import
import org.springframework.test.web.servlet.assertj.MockMvcTester

@SpringBootTest
@AutoConfigureMockMvc
@Import(TelemetryTest.InMemoryTracing::class)
@ExtendWith(OutputCaptureExtension::class)
class TelemetryTest(
    @Autowired private val mvc: MockMvcTester,
    @Autowired private val spanExporter: InMemorySpanExporter,
    @Autowired private val tracer: Tracer,
) {
    @TestConfiguration(proxyBeanMethods = false)
    class InMemoryTracing {
        @Bean
        fun inMemorySpanExporter(): InMemorySpanExporter = InMemorySpanExporter.create()

        @Bean
        fun inMemorySpanProcessor(exporter: InMemorySpanExporter): SpanProcessor = SimpleSpanProcessor.create(exporter)

        @Bean
        fun inMemoryLogExporter(): InMemoryLogRecordExporter = InMemoryLogRecordExporter.create()

        @Bean
        fun inMemoryLogProcessor(exporter: InMemoryLogRecordExporter): LogRecordProcessor =
            SimpleLogRecordProcessor.create(exporter)
    }

    @BeforeEach
    fun resetSpans() = spanExporter.reset()

    @Test
    fun `a SQL query span is a descendant of the HTTP server span`() {
        assertThat(mvc.get().uri("/api/health")).hasStatusOk()

        val spans = spanExporter.finishedSpanItems
        val serverSpan = spans.single { it.name == "http get /api/health" }
        val querySpan = spans.first { it.isSqlQuery() }
        assertThat(ancestorIds(querySpan, spans)).contains(serverSpan.spanId)
    }

    @Test
    fun `log lines written inside a span carry its trace and span ids`(output: CapturedOutput) {
        val span = tracer.nextSpan().name("test-span").start()
        try {
            tracer.withSpan(span).use {
                LoggerFactory.getLogger(TelemetryTest::class.java).info("inside span")
            }
        } finally {
            span.end()
        }

        val logLine = output.all.lines().single { it.contains("inside span") }
        assertThat(logLine)
            .contains("\"traceId\":\"${span.context().traceId()}\"")
            .contains("\"spanId\":\"${span.context().spanId()}\"")
    }

    @Test
    fun `the user id of a log line is exported`(
        @Autowired logExporter: InMemoryLogRecordExporter,
    ) {
        LoggerFactory
            .getLogger(TelemetryTest::class.java)
            .atInfo()
            .addKeyValue("user.id", 7L)
            .log("who")

        val record = logExporter.finishedLogRecordItems.last { it.bodyValue?.asString() == "who" }
        assertThat(record.attributes.asMap().map { (key, value) -> key.key to value.toString() })
            .contains("user.id" to "7")
    }

    @Test
    fun `HTTP server metrics are recorded`(
        @Autowired meterRegistry: MeterRegistry,
    ) {
        assertThat(mvc.get().uri("/api/health")).hasStatusOk()

        assertThat(meterRegistry.find("http.server.requests").timer()).isNotNull
    }

    private fun SpanData.isSqlQuery() =
        name == "query" && attributes.asMap().keys.any { it.key.startsWith("jdbc.query") }

    private fun ancestorIds(
        span: SpanData,
        spans: List<SpanData>,
    ): List<String> {
        val parent = spans.firstOrNull { it.spanId == span.parentSpanId } ?: return emptyList()
        return listOf(parent.spanId) + ancestorIds(parent, spans)
    }
}
