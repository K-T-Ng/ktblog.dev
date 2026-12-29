package dev.ktblog.api.exception

import dev.ktblog.api.domain.ProblemCode
import org.springframework.http.HttpStatus

class ProviderNotFoundException(
    registrationId: String,
) : ApiException(
        HttpStatus.NOT_FOUND,
        "Unknown sign-in provider '$registrationId'",
        code = ProblemCode.PROVIDER_NOT_FOUND,
    )
