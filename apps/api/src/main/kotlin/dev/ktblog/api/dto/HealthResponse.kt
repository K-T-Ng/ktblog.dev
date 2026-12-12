package dev.ktblog.api.dto

import dev.ktblog.api.service.HealthStatus

data class HealthResponse(
    val status: HealthStatus,
    val databaseReachable: Boolean,
)
