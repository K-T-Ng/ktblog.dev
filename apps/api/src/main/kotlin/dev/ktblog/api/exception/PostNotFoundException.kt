package dev.ktblog.api.exception

import org.springframework.http.HttpStatus

class PostNotFoundException(
    slug: String,
) : ApiException(HttpStatus.NOT_FOUND, "No published post with slug '$slug'")
