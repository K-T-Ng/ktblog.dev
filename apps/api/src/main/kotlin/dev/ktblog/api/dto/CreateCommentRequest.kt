package dev.ktblog.api.dto

import jakarta.validation.constraints.Pattern
import jakarta.validation.constraints.Size

private const val MAX_BODY = 2_000

class CreateCommentRequest(
    body: String,
    /** The comment answered, if this is a reply. */
    val replyToId: Long? = null,
) {
    /** Without leading and trailing whitespace, which is not stored and does not count towards the length. */
    @field:Size(min = 1, max = MAX_BODY)
    @field:Pattern(regexp = WITHOUT_NUL)
    val body: String = body.trim()
}
