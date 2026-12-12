package dev.ktblog.api.dto

enum class HealthStatus { UP, DEGRADED }

data class HealthReport(
    val status: HealthStatus,
    val databaseReachable: Boolean,
)
