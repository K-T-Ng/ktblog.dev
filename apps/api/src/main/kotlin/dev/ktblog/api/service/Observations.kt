package dev.ktblog.api.service

import io.micrometer.observation.Observation
import io.micrometer.observation.ObservationRegistry

fun <T> ObservationRegistry.observeOperation(
    name: String,
    operation: () -> T,
): T = Observation.createNotStarted(name, this).observe<T>(operation)
