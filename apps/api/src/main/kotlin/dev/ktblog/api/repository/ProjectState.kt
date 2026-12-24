package dev.ktblog.api.repository

import dev.ktblog.api.domain.ContentStatus
import java.time.Instant

/** A project as the admin sees it, without the text of its working copy beyond the name. */
data class ProjectState(
    val itemId: Long,
    val name: String,
    val revision: Long,
    /** When the working copy last changed. */
    val changedAt: Instant,
    private val visible: Boolean?,
    private val matchesPublished: Boolean,
) {
    val status: ContentStatus
        get() = ContentStatus.of(visible == true, matchesPublished)
}
