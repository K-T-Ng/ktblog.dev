package dev.ktblog.api.dto

import dev.ktblog.api.domain.ProblemCode

/**
 * The RFC 9457 Problem Details that errors are answered with. It only describes the body in the contract:
 * the responses themselves are Spring's `ProblemDetail`.
 */
data class ProblemResponse(
    val title: String,
    val status: Int,
    val detail: String,
    val instance: String?,
    /** Set for domain errors. */
    val code: ProblemCode?,
    /** Set with `publish_invalid`. */
    val errors: List<FieldError>?,
    /** Set with `rate_limited`. */
    val retryAfterSeconds: Long?,
)
