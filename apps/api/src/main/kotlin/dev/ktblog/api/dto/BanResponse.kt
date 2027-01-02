package dev.ktblog.api.dto

import dev.ktblog.api.domain.Provider
import java.time.Instant

data class BanResponse(
    val id: Long,
    val createdAt: Instant,
    val provider: Provider,
    /** Null once the user is deleted. */
    val displayName: String?,
)
