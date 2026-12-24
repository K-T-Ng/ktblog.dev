package dev.ktblog.api.dto

import dev.ktblog.api.domain.ContentStatus
import java.time.Instant

data class AdminPostSummaryResponse(
    val id: Long,
    val title: String,
    val status: ContentStatus,
    val publishedAt: Instant?,
    val updatedAt: Instant?,
    /** When the working copy last changed. */
    val changedAt: Instant,
)
