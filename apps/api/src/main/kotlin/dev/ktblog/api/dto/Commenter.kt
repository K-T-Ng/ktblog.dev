package dev.ktblog.api.dto

data class Commenter(
    val displayName: String,
    val avatarUrl: String?,
    val admin: Boolean,
)
