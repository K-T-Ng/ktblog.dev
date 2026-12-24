package dev.ktblog.api.dto

import dev.ktblog.api.domain.ContentStatus
import java.time.Instant

/** The working copy of a post and its state. */
data class AdminPostResponse(
    val id: Long,
    val title: String,
    val slug: String,
    val summary: String,
    val body: String,
    val revision: Long,
    val status: ContentStatus,
    /** True from the first publish on; the slug must not change then. */
    val slugFixed: Boolean,
    val publishedAt: Instant?,
    val updatedAt: Instant?,
    /** When the working copy last changed. */
    val changedAt: Instant,
)
