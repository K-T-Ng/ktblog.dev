package dev.ktblog.api.exception

import dev.ktblog.api.domain.ProblemCode
import dev.ktblog.api.dto.FieldError
import org.springframework.http.HttpStatus

class PublishInvalidException(
    errors: List<FieldError>,
) : ApiException(
        HttpStatus.UNPROCESSABLE_CONTENT,
        "The working copy is not ready to be published",
        code = ProblemCode.PUBLISH_INVALID,
        properties = mapOf("errors" to errors),
    )
