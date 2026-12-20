package dev.ktblog.api.dto

import dev.ktblog.api.service.Provider

data class CurrentUserResponse(
    val id: Long,
    val displayName: String,
    val avatarUrl: String?,
    val provider: Provider,
    val admin: Boolean,
)
