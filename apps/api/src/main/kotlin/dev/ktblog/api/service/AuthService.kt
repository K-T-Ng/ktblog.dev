package dev.ktblog.api.service

import dev.ktblog.api.domain.SignedInUser
import dev.ktblog.api.dto.CurrentUserResponse
import dev.ktblog.api.exception.UserNotFoundException
import dev.ktblog.api.repository.UserRepository
import io.micrometer.observation.ObservationRegistry
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

@Service
class AuthService(
    private val userRepository: UserRepository,
    private val observationRegistry: ObservationRegistry,
) {
    /** Name and avatar are read fresh from `users`; the session only carries id, provider and admin. */
    @Transactional(readOnly = true)
    fun currentUser(signedIn: SignedInUser): CurrentUserResponse =
        observationRegistry.observeOperation("auth.user.get") {
            val user = userRepository.findById(signedIn.userId).orElseThrow { UserNotFoundException() }
            CurrentUserResponse(signedIn.userId, user.displayName, user.avatarUrl, signedIn.provider, signedIn.admin)
        }

    /** Records the logout; the controller ends the session. Logging out without a session is not an error. */
    fun logout(hadSession: Boolean) {
        observationRegistry.observeTaggedOperation("auth.logout") { observation ->
            observation.lowCardinalityKeyValue("outcome", if (hadSession) "success" else "no_session")
        }
    }
}
