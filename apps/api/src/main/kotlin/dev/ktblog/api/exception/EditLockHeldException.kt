package dev.ktblog.api.exception

import dev.ktblog.api.domain.ProblemCode
import org.springframework.http.HttpStatus

class EditLockHeldException :
    ApiException(HttpStatus.CONFLICT, "Another tab or device holds the edit lock", code = ProblemCode.EDIT_LOCK_HELD)
