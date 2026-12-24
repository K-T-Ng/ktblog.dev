package dev.ktblog.api.exception

import org.springframework.http.HttpStatus

class SlugTakenException : ApiException(HttpStatus.CONFLICT, "Another post has this slug", code = "slug_taken")
