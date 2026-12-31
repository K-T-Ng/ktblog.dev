package dev.ktblog.api.service

import io.micrometer.observation.ObservationRegistry
import org.aspectj.lang.ProceedingJoinPoint
import org.aspectj.lang.annotation.Around
import org.aspectj.lang.annotation.Aspect
import org.springframework.core.Ordered
import org.springframework.core.annotation.Order
import org.springframework.stereotype.Component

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
    ): Any? =
        observationRegistry.observeTransaction(
            read.name,
            call,
            "it would not cover how that one opens and ends",
        ) { observation, failure ->
            if (failure != null && failure.expectedStatus() == null) observation.error(failure)
        }
}
