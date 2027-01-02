package dev.ktblog.api.service

import dev.ktblog.api.dto.BanPage
import dev.ktblog.api.dto.BanResponse
import dev.ktblog.api.exception.AdminProtectedException
import dev.ktblog.api.exception.BanNotFoundException
import dev.ktblog.api.exception.BanTargetNotFoundException
import dev.ktblog.api.repository.BanRepository
import dev.ktblog.api.repository.UserRepository
import io.micrometer.observation.ObservationRegistry
import org.springframework.data.domain.PageRequest
import org.springframework.data.repository.findByIdOrNull
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

/** Who may not like, comment or edit: bans of provider identities, which outlive the user. */
@Service
class BanService(
    private val banRepository: BanRepository,
    private val userRepository: UserRepository,
    private val adminAllowlist: AdminAllowlist,
    private val userContentEraser: UserContentEraser,
    private val observationRegistry: ObservationRegistry,
) {
    /** Bans the identity of user [userId]; a second ban keeps the first and still applies [deleteContent]. */
    @ObservedWrite("ban.create")
    @Transactional
    fun ban(
        userId: Long,
        deleteContent: Boolean,
    ) {
        observationRegistry.describeWrite(userId = userId)
        // Waits for a write of this user that is under way, so that nothing it stores escapes the erasing.
        val user =
            userRepository.lock(userId)?.let(userRepository::findByIdOrNull) ?: throw BanTargetNotFoundException(userId)
        if (adminAllowlist.isAdmin(user.provider, user.providerUserId)) {
            throw AdminProtectedException("The admin cannot be banned")
        }
        banRepository.insertIfAbsent(user.provider, user.providerUserId)
        if (deleteContent) userContentEraser.erase(userId)
    }

    @ObservedWrite("ban.delete")
    @Transactional
    fun lift(banId: Long) {
        if (banRepository.deleteIfPresent(banId) == 0) throw BanNotFoundException(banId)
    }

    @ObservedRead("bans.list")
    @Transactional(readOnly = true)
    fun list(
        page: Int,
        size: Int,
    ): BanPage {
        val result = banRepository.findNewest(PageRequest.of(page, size))
        return BanPage(
            items = result.content.map { BanResponse(it.id, it.createdAt, it.provider, it.displayName) },
            page = result.number,
            size = result.size,
            totalItems = result.totalElements,
            totalPages = result.totalPages,
        )
    }

    fun isBanned(userId: Long): Boolean = banRepository.existsForUser(userId)

    fun bannedAmong(userIds: Collection<Long>): Set<Long> = banRepository.findBannedUserIds(userIds).toSet()

    fun isCommenterBanned(commentId: Long): Boolean = banRepository.existsForCommenter(commentId)
}
