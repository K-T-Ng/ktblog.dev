package dev.ktblog.api.dto

/** Why [field] of a working copy stops it from being published. */
data class FieldError(
    val field: String,
    val message: String,
)
