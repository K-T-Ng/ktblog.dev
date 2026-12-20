package dev.ktblog.api.domain

import com.fasterxml.jackson.annotation.JsonValue

/** An external identity service a reader signs in with. */
enum class Provider(
    @get:JsonValue val registrationId: String,
) {
    GITHUB("github"),
    GOOGLE("google"),
    ;

    companion object {
        fun fromRegistrationId(id: String): Provider? = entries.firstOrNull { it.registrationId == id }
    }
}
