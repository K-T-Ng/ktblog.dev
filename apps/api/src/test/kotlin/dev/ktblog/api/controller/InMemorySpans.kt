package dev.ktblog.api.controller

import io.opentelemetry.sdk.testing.exporter.InMemorySpanExporter
import io.opentelemetry.sdk.trace.SpanProcessor
import io.opentelemetry.sdk.trace.export.SimpleSpanProcessor
import org.springframework.boot.test.context.TestConfiguration
import org.springframework.context.annotation.Bean

/**
 * Collects the spans of the tests that import it. Test classes with the same configuration share one application
 * context, and so one connection pool; the test database has too few connections for a pool per class.
 */
@TestConfiguration(proxyBeanMethods = false)
class InMemorySpans {
    // The exporter is no bean: Spring Boot would also batch spans into it, repeating them after a reset.
    @Bean
    fun inMemorySpanProcessor(): SpanProcessor = SimpleSpanProcessor.create(exporter)

    companion object {
        val exporter: InMemorySpanExporter = InMemorySpanExporter.create()
    }
}
