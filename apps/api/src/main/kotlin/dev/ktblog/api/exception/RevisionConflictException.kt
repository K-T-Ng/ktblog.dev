package dev.ktblog.api.exception

import dev.ktblog.api.domain.ProblemCode
import org.springframework.http.HttpStatus

class RevisionConflictException :
    ApiException(
        HttpStatus.CONFLICT,
        "The working copy has changed since this revision",
        code = ProblemCode.REVISION_CONFLICT,
    )
