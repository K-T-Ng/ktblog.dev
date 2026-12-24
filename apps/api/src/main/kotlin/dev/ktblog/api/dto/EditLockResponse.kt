package dev.ktblog.api.dto

import java.time.Instant
import java.util.UUID

data class EditLockResponse(
    val token: UUID,
    val expiresAt: Instant,
)
