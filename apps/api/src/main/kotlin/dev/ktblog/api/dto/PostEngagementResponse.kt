package dev.ktblog.api.dto

import dev.ktblog.api.domain.Commenting

data class PostEngagementResponse(
    val likeCount: Long,
    /** Comments and replies that are not deleted. */
    val commentCount: Long,
    /** Whether the caller likes the post; false for a signed-out caller. */
    val liked: Boolean,
    val commenting: Commenting,
)
