package dev.ktblog.api.repository

import dev.ktblog.api.domain.ContentStatus
import java.time.Instant

/** A post as the admin sees it, without the text of its working copy beyond the title. */
data class PostState(
    val itemId: Long,
    val title: String,
    val revision: Long,
    /** When the working copy last changed. */
    val changedAt: Instant,
    /** Null as long as the post was never published. */
    val publishedAt: Instant?,
    val updatedAt: Instant?,
    private val visible: Boolean?,
    private val matchesPublished: Boolean,
) {
    val status: ContentStatus
        get() =
            when {
                visible != true -> ContentStatus.DRAFT
                matchesPublished -> ContentStatus.PUBLISHED
                else -> ContentStatus.PUBLISHED_WITH_CHANGES
            }
}
