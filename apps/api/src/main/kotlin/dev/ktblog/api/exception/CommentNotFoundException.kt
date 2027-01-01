package dev.ktblog.api.exception

import dev.ktblog.api.domain.ProblemCode
import org.springframework.http.HttpStatus

class CommentNotFoundException(
    id: Long,
) : ApiException(HttpStatus.NOT_FOUND, "No comment $id", code = ProblemCode.COMMENT_NOT_FOUND)
