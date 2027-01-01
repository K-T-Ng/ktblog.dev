package dev.ktblog.api.dto

/** The oldest threads of a post, up to where the reader asked to see. */
data class CommentThreadWindow(
    val threads: List<CommentThread>,
    /** The `through` that shows the next threads too; null when everything is shown. */
    val nextThrough: Long?,
)
