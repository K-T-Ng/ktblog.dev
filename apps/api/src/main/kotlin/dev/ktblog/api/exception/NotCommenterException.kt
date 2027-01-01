package dev.ktblog.api.exception

import dev.ktblog.api.domain.ProblemCode
import org.springframework.http.HttpStatus

class NotCommenterException :
    ApiException(HttpStatus.FORBIDDEN, "This is not your comment", code = ProblemCode.NOT_COMMENTER)
