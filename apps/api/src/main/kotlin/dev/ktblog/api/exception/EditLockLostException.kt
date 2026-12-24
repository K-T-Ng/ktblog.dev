package dev.ktblog.api.exception

import org.springframework.http.HttpStatus

class EditLockLostException :
    ApiException(HttpStatus.CONFLICT, "The edit lock is no longer yours", code = "edit_lock_lost")
