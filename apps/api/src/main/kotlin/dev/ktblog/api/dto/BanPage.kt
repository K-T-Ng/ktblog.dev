package dev.ktblog.api.dto

data class BanPage(
    val items: List<BanResponse>,
    val page: Int,
    val size: Int,
    val totalItems: Long,
    val totalPages: Int,
)
