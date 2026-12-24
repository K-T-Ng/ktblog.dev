package dev.ktblog.api.exception

import org.springframework.http.HttpStatus

class RevisionConflictException :
    ApiException(HttpStatus.CONFLICT, "The working copy has changed since this revision", code = "revision_conflict")
