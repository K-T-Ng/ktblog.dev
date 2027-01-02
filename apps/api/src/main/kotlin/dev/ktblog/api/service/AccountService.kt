package dev.ktblog.api.service

import dev.ktblog.api.domain.SignedInUser
import dev.ktblog.api.exception.AdminProtectedException
import dev.ktblog.api.exception.UserNotFoundException
import dev.ktblog.api.repository.UserRepository
import io.micrometer.observation.ObservationRegistry
import org.springframework.data.repository.findByIdOrNull
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

/** What a user may do about their own user. */
@Service
class AccountService(
    private val userRepository: UserRepository,
    private val adminAllowlist: AdminAllowlist,
    private val userContentEraser: UserContentEraser,
    private val observationRegistry: ObservationRegistry,
) {
    /** Removes the user, their likes and the text of their comments. A ban of their identity stays. */
    @ObservedWrite("user.delete")
    @Transactional
    fun delete(signedIn: SignedInUser) {
        observationRegistry.describeWrite(userId = signedIn.userId)
        // Waits for a write of this user that is under way, so that nothing it stores escapes the erasing.
        val user =
            userRepository.lock(signedIn.userId)?.let(userRepository::findByIdOrNull) ?: throw UserNotFoundException()
        if (adminAllowlist.isAdmin(user.provider, user.providerUserId)) {
            throw AdminProtectedException("The admin cannot delete their user")
        }
        userContentEraser.erase(signedIn.userId)
        userRepository.deleteById(signedIn.userId)
    }
}
