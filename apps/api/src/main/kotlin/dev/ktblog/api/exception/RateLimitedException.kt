package dev.ktblog.api.exception

import dev.ktblog.api.domain.ProblemCode
import org.springframework.http.HttpStatus

class RateLimitedException(
    retryAfterSeconds: Long,
) : ApiException(
        HttpStatus.TOO_MANY_REQUESTS,
        "Too many comments in a short time",
        code = ProblemCode.RATE_LIMITED,
        properties = mapOf("retryAfterSeconds" to retryAfterSeconds),
    )
