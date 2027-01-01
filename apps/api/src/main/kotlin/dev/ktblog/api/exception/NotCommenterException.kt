package dev.ktblog.api.exception

import dev.ktblog.api.domain.ProblemCode
import org.springframework.http.HttpStatus

class NotCommenterException :
    ApiException(HttpStatus.FORBIDDEN, "Only the commenter may do this", code = ProblemCode.NOT_COMMENTER)
