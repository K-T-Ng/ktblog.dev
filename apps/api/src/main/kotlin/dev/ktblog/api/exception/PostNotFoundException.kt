package dev.ktblog.api.exception

import dev.ktblog.api.domain.ProblemCode
import org.springframework.http.HttpStatus

class PostNotFoundException(
    slug: String,
) : ApiException(HttpStatus.NOT_FOUND, "No published post with slug '$slug'", code = ProblemCode.POST_NOT_FOUND)
