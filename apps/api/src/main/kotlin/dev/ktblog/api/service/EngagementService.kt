package dev.ktblog.api.service

import dev.ktblog.api.domain.Commenting
import dev.ktblog.api.domain.SignedInUser
import dev.ktblog.api.dto.PostEngagementResponse
import dev.ktblog.api.entity.PostLikeId
import dev.ktblog.api.exception.UserBannedException
import dev.ktblog.api.exception.UserNotFoundException
import dev.ktblog.api.repository.CommentRepository
import dev.ktblog.api.repository.PostLikeRepository
import dev.ktblog.api.repository.PostRepository
import dev.ktblog.api.repository.UserRepository
import io.micrometer.observation.ObservationRegistry
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

/** What readers do with a published post; a hidden post does not exist for them. */
@Service
class EngagementService(
    private val postRepository: PostRepository,
    private val postLikeRepository: PostLikeRepository,
    private val userRepository: UserRepository,
    private val commentRepository: CommentRepository,
    private val banService: BanService,
    private val observationRegistry: ObservationRegistry,
) {
    @ObservedRead("engagement.get")
    @Transactional(readOnly = true)
    fun get(
        slug: String,
        viewer: SignedInUser?,
    ): PostEngagementResponse {
        val itemId = postRepository.visibleItemId(slug)
        // A session whose user no longer exists counts as signed out.
        val userId = viewer?.userId?.takeIf(userRepository::existsById)
        return PostEngagementResponse(
            likeCount = postLikeRepository.countByIdItemId(itemId),
            commentCount = commentRepository.countByItemIdAndDeletedAtIsNull(itemId),
            liked = userId != null && postLikeRepository.existsById(PostLikeId(itemId, userId)),
            commenting = commentingOf(userId),
        )
    }

    private fun commentingOf(userId: Long?): Commenting =
        when {
            userId == null -> Commenting.SIGN_IN_REQUIRED
            banService.isBanned(userId) -> Commenting.BANNED
            else -> Commenting.ALLOWED
        }

    @ObservedWrite("like.create")
    @Transactional
    fun like(
        slug: String,
        user: SignedInUser,
    ) {
        val id = likeOf(slug, user)
        postLikeRepository.insertIfAbsent(id.itemId, id.userId)
    }

    @ObservedWrite("like.delete")
    @Transactional
    fun unlike(
        slug: String,
        user: SignedInUser,
    ) {
        val id = likeOf(slug, user)
        postLikeRepository.deleteIfPresent(id.itemId, id.userId)
    }

    /**
     * The like [user] may have on the post. Locks the user's row, so that a ban that erases likes cannot miss one that
     * is being added.
     */
    private fun likeOf(
        slug: String,
        user: SignedInUser,
    ): PostLikeId {
        observationRegistry.describeWrite(userId = user.userId)
        userRepository.lock(user.userId) ?: throw UserNotFoundException()
        if (banService.isBanned(user.userId)) throw UserBannedException()
        return PostLikeId(postRepository.visibleItemId(slug), user.userId)
    }
}
