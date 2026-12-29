package dev.ktblog.api.exception

import dev.ktblog.api.domain.ProblemCode
import org.springframework.http.HttpStatus

/** The item is not in a state that allows the action. */
class ActionNotAllowedException(
    message: String,
) : ApiException(HttpStatus.CONFLICT, message, code = ProblemCode.ACTION_NOT_ALLOWED)
