package dev.ktblog.api.dto

import dev.ktblog.api.domain.ContentStatus
import java.time.Instant

data class AdminProjectSummaryResponse(
    val id: Long,
    val name: String,
    val status: ContentStatus,
    /** When the working copy last changed. */
    val changedAt: Instant,
)
