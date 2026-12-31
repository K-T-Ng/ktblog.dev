package dev.ktblog.api.controller

import io.opentelemetry.api.common.AttributeKey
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

fun SpanData.attribute(key: String): String? = attributes.get(AttributeKey.stringKey(key))
