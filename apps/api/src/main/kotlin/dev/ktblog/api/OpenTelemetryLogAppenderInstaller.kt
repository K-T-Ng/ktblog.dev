package dev.ktblog.api

import ch.qos.logback.classic.Logger
import ch.qos.logback.classic.LoggerContext
import io.opentelemetry.api.OpenTelemetry
import io.opentelemetry.instrumentation.logback.appender.v1_0.OpenTelemetryAppender
import org.slf4j.LoggerFactory
import org.springframework.beans.factory.InitializingBean
import org.springframework.stereotype.Component

/**
 * Attaches the OpenTelemetry Logback appender to the root logger so logs are exported via OTLP.
 * It is added in code, not in logback-spring.xml, to keep Boot's structured console logging untouched.
 */
@Component
class OpenTelemetryLogAppenderInstaller(
    private val openTelemetry: OpenTelemetry,
) : InitializingBean {
    override fun afterPropertiesSet() {
        val context = LoggerFactory.getILoggerFactory() as LoggerContext
        val appender =
            OpenTelemetryAppender().apply {
                this.context = context
                // The appender drops key-values unless named here. Only name ones without personal data or content.
                setKeyValuePairAttributesIncluded("content.item_id,outcome,user.id")
                start()
            }
        context.getLogger(Logger.ROOT_LOGGER_NAME).addAppender(appender)
        OpenTelemetryAppender.install(openTelemetry)
    }
}
