package dev.ktblog.api.exception

import dev.ktblog.api.domain.ProblemCode
import org.springframework.http.HttpStatus

class CommentsPausedException :
    ApiException(HttpStatus.FORBIDDEN, "Comments are paused.", code = ProblemCode.COMMENTS_PAUSED)
