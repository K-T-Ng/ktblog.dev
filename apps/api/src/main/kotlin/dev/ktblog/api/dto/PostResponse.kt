package dev.ktblog.api.dto

import java.time.Instant

data class PostResponse(
    val slug: String,
    val title: String,
    val summary: String,
    val body: String,
    val publishedAt: Instant,
    val updatedAt: Instant?,
)
