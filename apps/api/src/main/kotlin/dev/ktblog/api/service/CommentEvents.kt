package dev.ktblog.api.service

/** The events a comment leaves in the outbox (ADR 0012). */
internal const val COMMENT_CREATED = "comment.created"
internal const val COMMENT_EDITED = "comment.edited"

/** Their payload: only the id, because the comment is read when the event is delivered. */
internal data class CommentEvent(
    val commentId: Long,
)
