package dev.ktblog.api.dto

data class CommentSettingsResponse(
    /** While true, only the admin can comment, reply and edit. */
    val paused: Boolean,
)
