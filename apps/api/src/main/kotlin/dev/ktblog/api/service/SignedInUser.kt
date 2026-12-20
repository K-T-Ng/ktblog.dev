package dev.ktblog.api.service

import dev.ktblog.api.domain.Provider
import java.io.Serializable

/** What the session knows about the caller: internal id, provider and admin flag. Nothing personal. */
data class SignedInUser(
    val userId: Long,
    val provider: Provider,
    val admin: Boolean,
) : Serializable {
    companion object {
        private const val serialVersionUID = 1L
    }
}
