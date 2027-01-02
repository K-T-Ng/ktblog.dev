package dev.ktblog.api.dto

data class Commenter(
    val displayName: String,
    val avatarUrl: String?,
    val admin: Boolean,
    /** The id to ban them by. Null unless the caller is the admin. */
    val userId: Long?,
    /** Whether they are banned. Null unless the caller is the admin. */
    val banned: Boolean?,
)
