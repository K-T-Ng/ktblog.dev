package dev.ktblog.api.dto

data class PostEngagementResponse(
    val likeCount: Long,
    /** Whether the caller likes the post; false for a signed-out caller. */
    val liked: Boolean,
)
