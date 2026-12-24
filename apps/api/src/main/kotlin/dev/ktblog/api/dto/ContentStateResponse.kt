package dev.ktblog.api.dto

import dev.ktblog.api.domain.ContentStatus
import java.time.Instant

data class ContentStateResponse(
    val status: ContentStatus,
    val publishedAt: Instant?,
    val updatedAt: Instant?,
)
