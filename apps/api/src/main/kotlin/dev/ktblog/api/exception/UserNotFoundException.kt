package dev.ktblog.api.exception

import dev.ktblog.api.domain.ProblemCode
import org.springframework.http.HttpStatus

/** The session names a user that no longer exists, so the caller counts as signed out. */
class UserNotFoundException :
    ApiException(HttpStatus.UNAUTHORIZED, "Authentication required", code = ProblemCode.USER_NOT_FOUND)
