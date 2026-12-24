package dev.ktblog.api.exception

import org.springframework.http.HttpStatus

/** The item is not in a state that allows the action. */
class ActionNotAllowedException(
    message: String,
) : ApiException(HttpStatus.CONFLICT, message, code = "action_not_allowed")
