package dev.ktblog.api.service

import dev.ktblog.api.exception.ApiException
import io.micrometer.observation.Observation
import io.micrometer.observation.ObservationRegistry
import org.aspectj.lang.ProceedingJoinPoint
import org.aspectj.lang.annotation.Around
import org.aspectj.lang.annotation.Aspect
import org.slf4j.LoggerFactory
import org.slf4j.event.Level
import org.springframework.core.Ordered
import org.springframework.core.annotation.Order
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Component
import org.springframework.transaction.support.TransactionSynchronizationManager

/** Wraps the transaction of an [ObservedWrite] method, so the observation ends after commit or rollback. */
@Aspect
@Component
// Ahead of Spring's transaction interceptor, which has the lowest precedence.
@Order(Ordered.LOWEST_PRECEDENCE - 1)
class ObservedWriteAspect(
    private val observationRegistry: ObservationRegistry,
) {
    private val log = LoggerFactory.getLogger(ObservedWriteAspect::class.java)

    @Around("@annotation(write)")
    fun observe(
        call: ProceedingJoinPoint,
        write: ObservedWrite,
    ): Any? {
        check(!TransactionSynchronizationManager.isActualTransactionActive()) {
            "${write.name} must not run inside a transaction: its outcome would be unknown"
        }
        val observation = Observation.createNotStarted(write.name, observationRegistry).start()
        try {
            observation.openScope().use {
                val result = runCatching { call.proceed() }
                report(observation, write.name, result.exceptionOrNull())
                return result.getOrThrow()
            }
        } finally {
            observation.stop()
        }
    }

    private fun report(
        observation: Observation,
        name: String,
        failure: Throwable?,
    ) {
        val outcome = WriteOutcome.of(failure)
        observation.lowCardinalityKeyValue("outcome", outcome.tag)
        // Only an unexpected failure marks the span, so that normal conflicts do not look like outages.
        if (outcome == WriteOutcome.ROLLED_BACK) failure?.let(observation::error)
        // Editors renew their lock all the time.
        if (name == "content.lock.renew" && outcome == WriteOutcome.COMMITTED) return
        val line = log.atLevel(outcome.logLevel).addKeyValue("outcome", outcome.tag)
        observation.contextView
            .getHighCardinalityKeyValue(ITEM_ID_KEY)
            ?.let { line.addKeyValue(ITEM_ID_KEY, it.value) }
        line.log("$name ${outcome.tag}")
    }

    private enum class WriteOutcome(
        val tag: String,
        val logLevel: Level,
    ) {
        COMMITTED("committed", Level.INFO),
        CONFLICT("conflict", Level.WARN),
        REJECTED("rejected", Level.WARN),
        ROLLED_BACK("rolled_back", Level.ERROR),
        ;

        companion object {
            fun of(failure: Throwable?): WriteOutcome =
                when {
                    failure == null -> COMMITTED
                    failure !is ApiException -> ROLLED_BACK
                    failure.status == HttpStatus.CONFLICT -> CONFLICT
                    failure.status.is4xxClientError -> REJECTED
                    else -> ROLLED_BACK
                }
        }
    }
}
