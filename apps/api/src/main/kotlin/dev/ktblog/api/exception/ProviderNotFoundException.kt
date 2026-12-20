package dev.ktblog.api.exception

import org.springframework.http.HttpStatus

class ProviderNotFoundException(
    registrationId: String,
) : ApiException(HttpStatus.NOT_FOUND, "Unknown sign-in provider '$registrationId'")
