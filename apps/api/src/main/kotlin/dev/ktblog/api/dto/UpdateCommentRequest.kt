package dev.ktblog.api.dto

import jakarta.validation.constraints.Pattern
import jakarta.validation.constraints.Size

class UpdateCommentRequest(
    body: String,
) {
    /** Without leading and trailing whitespace, which is not stored and does not count towards the length. */
    @field:Size(min = 1, max = MAX_COMMENT_BODY)
    @field:Pattern(regexp = WITHOUT_NUL)
    val body: String = body.trim()
}
