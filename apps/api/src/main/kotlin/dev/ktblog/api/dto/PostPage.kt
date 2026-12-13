package dev.ktblog.api.dto

data class PostPage(
    val items: List<PostSummaryResponse>,
    val page: Int,
    val size: Int,
    val totalItems: Long,
    val totalPages: Int,
)
