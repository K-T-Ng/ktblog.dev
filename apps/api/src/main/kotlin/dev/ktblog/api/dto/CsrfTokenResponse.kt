package dev.ktblog.api.dto

data class CsrfTokenResponse(
    val headerName: String,
    val token: String,
)
