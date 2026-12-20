package dev.ktblog.api.service

import io.micrometer.observation.Observation
import io.micrometer.observation.ObservationRegistry

fun <T> ObservationRegistry.observeOperation(
    name: String,
    operation: () -> T,
): T = Observation.createNotStarted(name, this).observe<T>(operation)

/** Like [observeOperation], for operations that tag the observation (low-cardinality values only) while running. */
fun <T> ObservationRegistry.observeTaggedOperation(
    name: String,
    operation: (Observation) -> T,
): T {
    val observation = Observation.createNotStarted(name, this)
    return observation.observe<T> { operation(observation) }
}
