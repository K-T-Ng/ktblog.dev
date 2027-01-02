package dev.ktblog.api.service

import dev.ktblog.api.domain.Commenting
import dev.ktblog.api.domain.SignedInUser
import dev.ktblog.api.entity.User
import dev.ktblog.api.exception.CommentsPausedException
import dev.ktblog.api.exception.UserBannedException
import dev.ktblog.api.exception.UserNotFoundException
import dev.ktblog.api.repository.UserRepository
import org.springframework.stereotype.Component

/** Who may comment: the user behind a write, and whether they may make it. */
@Component
class Commenters(
    private val userRepository: UserRepository,
    private val banService: BanService,
    private val commentSettingsService: CommentSettingsService,
) {
    /** Locks the user's row until the transaction ends, which every comment write does first. */
    fun lock(userId: Long) {
        userRepository.lock(userId) ?: throw UserNotFoundException()
    }

    fun refuseBanned(userId: Long) {
        if (banService.isBanned(userId)) throw UserBannedException()
    }

    /** The pause does not hold for the admin. */
    fun refusePaused(user: SignedInUser) {
        if (!user.admin && commentSettingsService.isPaused()) throw CommentsPausedException()
    }

    /** What the user [userId], null for a signed-out caller, may do about comments. */
    fun commentingOf(
        userId: Long?,
        admin: Boolean,
    ): Commenting =
        when {
            userId != null && banService.isBanned(userId) -> Commenting.BANNED

            // A session without a user is signed out, so it does not count as the admin's.
            (userId == null || !admin) && commentSettingsService.isPaused() -> Commenting.PAUSED

            userId == null -> Commenting.SIGN_IN_REQUIRED

            else -> Commenting.ALLOWED
        }

    fun reference(userId: Long): User = userRepository.getReferenceById(userId)
}
