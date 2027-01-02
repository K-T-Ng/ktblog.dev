package dev.ktblog.api.dto

import java.time.Instant

data class AdminCommentResponse(
    val id: Long,
    val body: String,
    val createdAt: Instant,
    val editedAt: Instant?,
    val post: AdminCommentPost,
    val commenter: AdminCommenter,
)
