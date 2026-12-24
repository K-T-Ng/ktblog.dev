package dev.ktblog.api.dto

import dev.ktblog.api.domain.ContentStatus

data class SavedDraftResponse(
    val revision: Long,
    val status: ContentStatus,
)
