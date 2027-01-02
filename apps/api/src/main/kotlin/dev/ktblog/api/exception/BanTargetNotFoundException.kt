package dev.ktblog.api.exception

import dev.ktblog.api.domain.ProblemCode
import org.springframework.http.HttpStatus

/** The user to ban no longer exists. */
class BanTargetNotFoundException(
    userId: Long,
) : ApiException(HttpStatus.NOT_FOUND, "No user $userId", code = ProblemCode.BAN_TARGET_NOT_FOUND)
