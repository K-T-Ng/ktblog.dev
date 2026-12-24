package dev.ktblog.api.dto

import dev.ktblog.api.domain.ContentStatus
import java.time.Instant

/** The working copy of a project and its state. */
data class AdminProjectResponse(
    val id: Long,
    val name: String,
    val summary: String,
    val description: String,
    val techTags: List<String>,
    val links: List<String>,
    val revision: Long,
    val status: ContentStatus,
    /** When the working copy last changed. */
    val changedAt: Instant,
)
