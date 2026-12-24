package dev.ktblog.api.dto

import jakarta.validation.constraints.Size

private const val MAX_TITLE = 200
private const val MAX_SLUG = 200
private const val MAX_SUMMARY = 500
private const val MAX_BODY = 200_000

/** All fields of a post's working copy. They may be blank until the post is published. */
data class SavePostDraftRequest(
    /** The revision that these fields are a change of. */
    val revision: Long,
    @field:Size(max = MAX_TITLE) val title: String,
    @field:Size(max = MAX_SLUG) val slug: String,
    @field:Size(max = MAX_SUMMARY) val summary: String,
    @field:Size(max = MAX_BODY) val body: String,
)
