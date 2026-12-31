package dev.ktblog.api.testsupport

import io.opentelemetry.api.OpenTelemetry
import io.opentelemetry.api.common.AttributeKey
import io.opentelemetry.instrumentation.logback.appender.v1_0.OpenTelemetryAppender
import io.opentelemetry.sdk.logs.LogRecordProcessor
import io.opentelemetry.sdk.logs.export.SimpleLogRecordProcessor
import io.opentelemetry.sdk.testing.exporter.InMemoryLogRecordExporter
import io.opentelemetry.sdk.testing.exporter.InMemorySpanExporter
import io.opentelemetry.sdk.trace.SpanProcessor
import io.opentelemetry.sdk.trace.data.SpanData
import io.opentelemetry.sdk.trace.export.SimpleSpanProcessor
import org.springframework.boot.test.context.TestConfiguration
import org.springframework.context.annotation.Bean

/**
 * Collects the spans and log records of the tests that import it. Test classes with the same configuration share one
 * application context, and so one connection pool; the test database has few connections.
 */
@TestConfiguration(proxyBeanMethods = false)
class InMemoryTelemetry {
    // The exporters are no beans: Spring Boot would also batch into them, repeating records after a reset.
    @Bean
    fun inMemorySpanProcessor(): SpanProcessor = SimpleSpanProcessor.create(spans)

    @Bean
    fun inMemoryLogProcessor(): LogRecordProcessor = SimpleLogRecordProcessor.create(logs)

    companion object {
        val spans: InMemorySpanExporter = InMemorySpanExporter.create()
        val logs: InMemoryLogRecordExporter = InMemoryLogRecordExporter.create()
    }
}

/**
 * The Logback appender is global and exports to the context created last. A test that reads [InMemoryTelemetry.logs]
 * calls this first, because a cached context may no longer be that one.
 */
fun exportLogsTo(openTelemetry: OpenTelemetry) = OpenTelemetryAppender.install(openTelemetry)

fun SpanData.attribute(key: String): String? = attributes.get(AttributeKey.stringKey(key))
