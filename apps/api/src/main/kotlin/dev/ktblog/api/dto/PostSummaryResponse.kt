package dev.ktblog.api.dto

import java.time.Instant

data class PostSummaryResponse(
    val slug: String,
    val title: String,
    val summary: String,
    val publishedAt: Instant,
)
