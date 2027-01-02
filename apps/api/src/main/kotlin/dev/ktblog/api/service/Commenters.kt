package dev.ktblog.api.service

import dev.ktblog.api.entity.User
import dev.ktblog.api.exception.UserBannedException
import dev.ktblog.api.exception.UserNotFoundException
import dev.ktblog.api.repository.UserRepository
import org.springframework.stereotype.Component

/** The user behind a comment write, and whether they may make it. */
@Component
class Commenters(
    private val userRepository: UserRepository,
    private val banService: BanService,
) {
    /** Locks the user's row until the transaction ends, which every comment write does first. */
    fun lock(userId: Long) {
        userRepository.lock(userId) ?: throw UserNotFoundException()
    }

    fun refuseBanned(userId: Long) {
        if (banService.isBanned(userId)) throw UserBannedException()
    }

    fun reference(userId: Long): User = userRepository.getReferenceById(userId)
}
