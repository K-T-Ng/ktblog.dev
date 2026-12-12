package dev.ktblog.api.dto

data class HealthResponse(
    val status: HealthStatus,
    val databaseReachable: Boolean,
)
