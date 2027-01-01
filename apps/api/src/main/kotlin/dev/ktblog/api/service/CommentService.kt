package dev.ktblog.api.service

import dev.ktblog.api.domain.SignedInUser
import dev.ktblog.api.dto.CommentResponse
import dev.ktblog.api.dto.CommentThread
import dev.ktblog.api.dto.CommentThreadWindow
import dev.ktblog.api.dto.Commenter
import dev.ktblog.api.entity.Comment
import dev.ktblog.api.exception.CommentNotFoundException
import dev.ktblog.api.exception.RateLimitedException
import dev.ktblog.api.exception.UserNotFoundException
import dev.ktblog.api.repository.CommentRepository
import dev.ktblog.api.repository.PostRepository
import dev.ktblog.api.repository.UserRepository
import io.micrometer.observation.ObservationRegistry
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

private const val THREADS_PER_STEP = 20

/** The comments under a published post, in threads with one level of replies. */
@Service
class CommentService(
    private val postRepository: PostRepository,
    private val commentRepository: CommentRepository,
    private val userRepository: UserRepository,
    private val adminAllowlist: AdminAllowlist,
    private val observationRegistry: ObservationRegistry,
) {
    /**
     * The oldest threads with all their replies: at least 20, and as far as the thread of comment [through].
     * A [through] that is not a comment of this post is ignored.
     */
    @ObservedRead("comments.list")
    @Transactional(readOnly = true)
    fun list(
        slug: String,
        through: Long?,
        viewer: SignedInUser?,
    ): CommentThreadWindow {
        val itemId = postRepository.visibleItemId(slug)
        val threadIds = commentRepository.findThreadIds(itemId)
        if (threadIds.isEmpty()) return CommentThreadWindow(emptyList(), null)
        // A deleted comment still marks its place: nextThrough may name one, and so may an old link.
        val target = through?.let { commentRepository.findByIdAndItemId(it, itemId) }
        val targetPosition = target?.let { threadIds.indexOf(it.threadId ?: it.id) + 1 } ?: 0
        val shown = maxOf(THREADS_PER_STEP, targetPosition).coerceAtMost(threadIds.size)
        val comments = commentRepository.findThreadsUpTo(itemId, threadIds[shown - 1])
        return CommentThreadWindow(
            threads = threadsOf(comments, viewer),
            nextThrough =
                if (shown < threadIds.size) {
                    threadIds[minOf(shown + THREADS_PER_STEP, threadIds.size) - 1]
                } else {
                    null
                },
        )
    }

    /** Publishes [body] under the post, in the thread of comment [replyToId] if given; returns the new id. */
    @ObservedWrite("comment.create")
    @Transactional
    fun create(
        slug: String,
        body: String,
        replyToId: Long?,
        user: SignedInUser,
    ): Long {
        observationRegistry.describeWrite(userId = user.userId)
        // The lock comes first: it makes parallel posts of one user count each other against the rate limit.
        userRepository.lock(user.userId) ?: throw UserNotFoundException()
        val itemId = postRepository.visibleItemId(slug)
        val target =
            replyToId?.let {
                commentRepository.findByIdAndItemIdAndDeletedAtIsNull(it, itemId) ?: throw CommentNotFoundException(it)
            }
        checkRateLimit(user)
        val comment =
            commentRepository.save(
                Comment(
                    itemId = itemId,
                    user = userRepository.getReferenceById(user.userId),
                    threadId = target?.let { it.threadId ?: it.id },
                    replyToId = target?.id,
                    body = body,
                ),
            )
        val id = checkNotNull(comment.id)
        observationRegistry.currentObservation?.highCardinalityKeyValue("comment.id", id.toString())
        return id
    }

    private fun checkRateLimit(user: SignedInUser) {
        if (user.admin) return
        commentRepository.secondsUntilAllowed(user.userId)?.let { throw RateLimitedException(it) }
    }

    private fun threadsOf(
        comments: List<Comment>,
        viewer: SignedInUser?,
    ): List<CommentThread> {
        val byId = comments.associateBy { it.id }
        val replies = comments.filter { it.threadId != null }.groupBy { it.threadId }

        fun response(comment: Comment) = response(comment, comment.replyToId?.let(byId::get), viewer)
        return comments
            .filter { it.threadId == null }
            .map { top -> CommentThread(response(top), replies[top.id].orEmpty().map(::response)) }
    }

    private fun response(
        comment: Comment,
        answered: Comment?,
        viewer: SignedInUser?,
    ): CommentResponse {
        val user = comment.user.takeIf { comment.deletedAt == null }
        return CommentResponse(
            id = checkNotNull(comment.id),
            body = comment.body,
            commenter =
                user?.let {
                    Commenter(it.displayName, it.avatarUrl, adminAllowlist.isAdmin(it.provider, it.providerUserId))
                },
            createdAt = checkNotNull(comment.createdAt),
            editedAt = comment.editedAt,
            // Only a reply to a reply says whom it answers, and not once that comment is deleted.
            replyingTo = answered?.takeIf { it.threadId != null && it.deletedAt == null }?.user?.displayName,
            mine = viewer != null && user?.id == viewer.userId,
        )
    }
}
