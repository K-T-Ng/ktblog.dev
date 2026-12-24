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

/** Adds what a write knows about itself to the current observation; only kind and takeover reach metrics. */
fun ObservationRegistry.describeWrite(
    contentKind: String? = null,
    itemId: Long? = null,
    revision: Long? = null,
    userId: Long? = null,
    lockTakeover: Boolean? = null,
) {
    val observation = currentObservation ?: return
    contentKind?.let { observation.lowCardinalityKeyValue("content.kind", it) }
    lockTakeover?.let { observation.lowCardinalityKeyValue("lock.takeover", it.toString()) }
    itemId?.let { observation.highCardinalityKeyValue(ITEM_ID_KEY, it.toString()) }
    revision?.let { observation.highCardinalityKeyValue("content.revision", it.toString()) }
    userId?.let { observation.highCardinalityKeyValue("user.id", it.toString()) }
}

internal const val ITEM_ID_KEY = "content.item_id"
