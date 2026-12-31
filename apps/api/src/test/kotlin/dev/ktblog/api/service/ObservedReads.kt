package dev.ktblog.api.service

import io.micrometer.observation.ObservationRegistry
import org.springframework.aop.aspectj.annotation.AspectJProxyFactory

/** [service] with its [ObservedRead] methods observed, for tests that run without a Spring context. */
fun <T : Any> observingReads(
    service: T,
    observations: ObservationRegistry,
): T =
    AspectJProxyFactory(service)
        .apply { addAspect(ObservedReadAspect(observations)) }
        .getProxy<T>()
