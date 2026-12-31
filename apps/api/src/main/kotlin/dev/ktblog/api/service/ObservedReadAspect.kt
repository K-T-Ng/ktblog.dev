package dev.ktblog.api.service

import dev.ktblog.api.exception.ApiException
import io.micrometer.observation.Observation
import io.micrometer.observation.ObservationRegistry
import org.aspectj.lang.ProceedingJoinPoint
import org.aspectj.lang.annotation.Around
import org.aspectj.lang.annotation.Aspect
import org.springframework.core.Ordered
import org.springframework.core.annotation.Order
import org.springframework.stereotype.Component
import org.springframework.transaction.support.TransactionSynchronizationManager

/** Wraps the transaction of an [ObservedRead] method, so that a transaction that cannot open is recorded too. */
@Aspect
@Component
// Ahead of Spring's transaction interceptor, which has the lowest precedence.
@Order(Ordered.LOWEST_PRECEDENCE - 1)
class ObservedReadAspect(
    private val observationRegistry: ObservationRegistry,
) {
    @Around("@annotation(read)")
    fun observe(
        call: ProceedingJoinPoint,
        read: ObservedRead,
    ): Any? {
        check(!TransactionSynchronizationManager.isActualTransactionActive()) {
            "${read.name} must not run inside a transaction: it would not cover how that one opens and ends"
        }
        val observation = Observation.createNotStarted(read.name, observationRegistry).start()
        try {
            observation.openScope().use {
                return runCatching { call.proceed() }
                    // An expected 4xx is an answer, not a fault.
                    .onFailure { if (!it.isExpected()) observation.error(it) }
                    .getOrThrow()
            }
        } finally {
            observation.stop()
        }
    }

    private fun Throwable.isExpected() = this is ApiException && status.is4xxClientError
}
