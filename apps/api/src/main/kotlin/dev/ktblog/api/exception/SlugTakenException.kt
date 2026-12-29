package dev.ktblog.api.exception

import dev.ktblog.api.domain.ProblemCode
import org.springframework.http.HttpStatus

class SlugTakenException :
    ApiException(HttpStatus.CONFLICT, "Another post has this slug", code = ProblemCode.SLUG_TAKEN)
