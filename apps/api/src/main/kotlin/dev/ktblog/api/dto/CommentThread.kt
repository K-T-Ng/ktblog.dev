package dev.ktblog.api.dto

data class CommentThread(
    val comment: CommentResponse,
    val replies: List<CommentResponse>,
)
