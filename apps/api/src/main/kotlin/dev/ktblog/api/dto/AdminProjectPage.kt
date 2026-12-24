package dev.ktblog.api.dto

data class AdminProjectPage(
    val items: List<AdminProjectSummaryResponse>,
    val page: Int,
    val size: Int,
    val totalItems: Long,
    val totalPages: Int,
)
