package dev.ktblog.api.dto

data class AdminPostPage(
    val items: List<AdminPostSummaryResponse>,
    val page: Int,
    val size: Int,
    val totalItems: Long,
    val totalPages: Int,
)
