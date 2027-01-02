package dev.ktblog.api.dto

import dev.ktblog.api.domain.Provider

data class AdminCommenter(
    val userId: Long,
    val displayName: String,
    val avatarUrl: String?,
    val provider: Provider,
    val admin: Boolean,
    val banned: Boolean,
)
