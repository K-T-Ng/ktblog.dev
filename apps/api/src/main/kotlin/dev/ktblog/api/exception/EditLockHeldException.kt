package dev.ktblog.api.exception

import org.springframework.http.HttpStatus

class EditLockHeldException :
    ApiException(HttpStatus.CONFLICT, "Another tab or device holds the edit lock", code = "edit_lock_held")
