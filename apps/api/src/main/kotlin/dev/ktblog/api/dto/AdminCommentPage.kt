package dev.ktblog.api.dto

data class AdminCommentPage(
    val items: List<AdminCommentResponse>,
    val page: Int,
    val size: Int,
    val totalItems: Long,
    val totalPages: Int,
)
