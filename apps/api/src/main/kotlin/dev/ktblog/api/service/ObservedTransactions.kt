package dev.ktblog.api.service

import dev.ktblog.api.exception.ApiException
import io.micrometer.observation.Observation
import io.micrometer.observation.ObservationRegistry
import org.aspectj.lang.ProceedingJoinPoint
import org.springframework.http.HttpStatus
import org.springframework.transaction.support.TransactionSynchronizationManager

/**
 * Observes the transaction of [call] as [name], from before it opens until after it ends. [report] is told the failure,
 * or null, while the observation's scope is still open.
 */
internal fun ObservationRegistry.observeTransaction(
    name: String,
    call: ProceedingJoinPoint,
    whyNotNested: String,
    report: (Observation, Throwable?) -> Unit,
): Any? {
    check(!TransactionSynchronizationManager.isActualTransactionActive()) {
        "$name must not run inside a transaction: $whyNotNested"
    }
    val observation = Observation.createNotStarted(name, this).start()
    try {
        observation.openScope().use {
            val result = runCatching { call.proceed() }
            report(observation, result.exceptionOrNull())
            return result.getOrThrow()
        }
    } finally {
        observation.stop()
    }
}

/** The status of an expected 4xx, which is an answer and not a fault; null for any other failure. */
internal fun Throwable.expectedStatus(): HttpStatus? = (this as? ApiException)?.status?.takeIf { it.is4xxClientError }
