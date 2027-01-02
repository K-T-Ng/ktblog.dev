package dev.ktblog.api.domain

import java.io.Serializable
import java.security.Principal

/**
 * What the session knows about the caller: internal id, provider and admin flag. Nothing personal.
 * Its name is the user id, by which the session store indexes the sessions of a user.
 */
data class SignedInUser(
    val userId: Long,
    val provider: Provider,
    val admin: Boolean,
) : Principal,
    Serializable {
    override fun getName() = userId.toString()

    companion object {
        private const val serialVersionUID = 1L
    }
}
