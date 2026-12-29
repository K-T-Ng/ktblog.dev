package dev.ktblog.api.exception

import dev.ktblog.api.domain.ProblemCode
import org.springframework.http.HttpStatus

/** An expected failure that the API reports to clients as the given [status] with Problem Details. */
abstract class ApiException(
    val status: HttpStatus,
    message: String,
    /** What clients decide by. */
    val code: ProblemCode,
    /** Further members of the Problem Details. */
    val properties: Map<String, Any> = emptyMap(),
) : RuntimeException(message)
