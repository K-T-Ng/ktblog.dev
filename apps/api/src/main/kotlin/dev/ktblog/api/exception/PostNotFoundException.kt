package dev.ktblog.api.exception

import org.springframework.http.HttpStatus
import org.springframework.web.ErrorResponseException

class PostNotFoundException(
    slug: String,
) : ErrorResponseException(HttpStatus.NOT_FOUND) {
    init {
        body.detail = "No published post with slug '$slug'"
    }
}
