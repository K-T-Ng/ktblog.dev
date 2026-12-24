package dev.ktblog.api.dto

import dev.ktblog.api.domain.ContentStatus
import java.time.Instant

/** The working copy of the About page and its state. */
data class AdminAboutResponse(
    /** The content item, which the edit lock and publishing are addressed to. */
    val id: Long,
    val introduction: String,
    val stack: List<AboutStackGroup>,
    val revision: Long,
    val status: ContentStatus,
    /** When the working copy last changed. */
    val changedAt: Instant,
)
