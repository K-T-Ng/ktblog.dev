package dev.ktblog.api.dto

import java.time.Instant

data class CommentResponse(
    val id: Long,
    /** Null when the comment is deleted, as is [commenter]. */
    val body: String?,
    val commenter: Commenter?,
    val createdAt: Instant,
    val editedAt: Instant?,
    /** The name of whom a reply to a reply answers. */
    val replyingTo: String?,
    /** Whether the caller wrote it. */
    val mine: Boolean,
)
