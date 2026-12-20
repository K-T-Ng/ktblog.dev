package dev.ktblog.api.service

import dev.ktblog.api.dto.CurrentUserResponse
import dev.ktblog.api.exception.UserNotFoundException
import dev.ktblog.api.repository.UserRepository
import io.micrometer.observation.ObservationRegistry
import jakarta.servlet.http.HttpSession
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

@Service
class AuthService(
    private val userRepository: UserRepository,
    private val observationRegistry: ObservationRegistry,
) {
    /** Name and avatar are read fresh from `users`; the session only carries id, provider and admin. */
    @Transactional(readOnly = true)
    fun currentUser(signedIn: SignedInUser): CurrentUserResponse {
        val user = userRepository.findById(signedIn.userId).orElseThrow { UserNotFoundException() }
        return CurrentUserResponse(signedIn.userId, user.displayName, user.avatarUrl, signedIn.provider, signedIn.admin)
    }

    /** Ends the caller's session if there is one; calling it without a session is not an error. */
    fun logout(session: HttpSession?) {
        observationRegistry.observeTaggedOperation("auth.logout") { observation ->
            observation.lowCardinalityKeyValue("outcome", if (session == null) "no_session" else "success")
            session?.invalidate()
        }
    }
}
