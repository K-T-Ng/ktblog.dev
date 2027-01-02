package dev.ktblog.api.exception

import dev.ktblog.api.domain.ProblemCode
import org.springframework.http.HttpStatus

/** The action would take something from the admin that the site does not allow to be taken. */
class AdminProtectedException(
    message: String,
) : ApiException(HttpStatus.FORBIDDEN, message, code = ProblemCode.ADMIN_PROTECTED)
