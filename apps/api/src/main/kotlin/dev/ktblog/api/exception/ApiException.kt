package dev.ktblog.api.exception

import org.springframework.http.HttpStatus

/** An expected failure that the API reports to clients as the given [status] with Problem Details. */
abstract class ApiException(
    val status: HttpStatus,
    message: String,
    /** A stable `snake_case` name that clients decide by. */
    val code: String? = null,
) : RuntimeException(message)
