package dev.ktblog.api.exception

import dev.ktblog.api.domain.ProblemCode
import org.springframework.http.HttpStatus

class EditLockLostException :
    ApiException(HttpStatus.CONFLICT, "The edit lock is no longer yours", code = ProblemCode.EDIT_LOCK_LOST)
