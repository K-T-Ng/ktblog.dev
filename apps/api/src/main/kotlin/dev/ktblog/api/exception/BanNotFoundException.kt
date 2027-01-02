package dev.ktblog.api.exception

import dev.ktblog.api.domain.ProblemCode
import org.springframework.http.HttpStatus

class BanNotFoundException(
    id: Long,
) : ApiException(HttpStatus.NOT_FOUND, "No ban $id", code = ProblemCode.BAN_NOT_FOUND)
