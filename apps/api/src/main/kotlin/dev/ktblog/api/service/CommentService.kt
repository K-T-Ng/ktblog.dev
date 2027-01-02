package dev.ktblog.api.service

import dev.ktblog.api.domain.SignedInUser
import dev.ktblog.api.dto.CommentResponse
import dev.ktblog.api.dto.CommentThread
import dev.ktblog.api.dto.CommentThreadWindow
import dev.ktblog.api.dto.Commenter
import dev.ktblog.api.entity.Comment
import dev.ktblog.api.exception.CommentNotFoundException
import dev.ktblog.api.exception.NotCommenterException
import dev.ktblog.api.exception.RateLimitedException
import dev.ktblog.api.repository.CommentRepository
import dev.ktblog.api.repository.PostRepository
import io.micrometer.observation.ObservationRegistry
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

private const val THREADS_PER_STEP = 20

/** The comments under a published post, in threads with one level of replies. */
@Service
class CommentService(
    private val postRepository: PostRepository,
    private val commentRepository: CommentRepository,
    private val commenters: Commenters,
    private val commenterDescriptions: CommenterDescriptions,
    private val outbox: Outbox,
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
        // Counted rather than looked up: if the thread is gone from the list, the next one takes its place.
        val targetPosition =
            target?.let { comment ->
                val top = checkNotNull(comment.threadId ?: comment.id)
                threadIds.count { it < top } + 1
            } ?: 0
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
        commenters.lock(user.userId)
        commenters.refuseBanned(user.userId)
        commenters.refusePaused(user)
        val itemId = postRepository.visibleItemId(slug)
        val target =
            replyToId?.let {
                commentRepository.findByIdAndItemId(it, itemId)?.takeIf { found -> found.deletedAt == null }
                    ?: throw CommentNotFoundException(it)
            }
        checkRateLimit(user)
        val comment =
            commentRepository.save(
                Comment(
                    itemId = itemId,
                    user = commenters.reference(user.userId),
                    threadId = target?.let { it.threadId ?: it.id },
                    replyToId = target?.id,
                    body = body,
                ),
            )
        val id = checkNotNull(comment.id)
        observationRegistry.currentObservation?.highCardinalityKeyValue("comment.id", id.toString())
        announce(COMMENT_CREATED, id, user)
        return id
    }

    /** Replaces the text of comment [id] with [body]; the text it already has changes nothing. */
    @ObservedWrite("comment.update")
    @Transactional
    fun update(
        id: Long,
        body: String,
        user: SignedInUser,
    ) {
        val comment = commentToChange(id, user)
        if (comment.user?.id != user.userId) throw NotCommenterException()
        commenters.refuseBanned(user.userId)
        commenters.refusePaused(user)
        if (comment.body == body) return
        checkEditInterval(id, user)
        // The admin may have deleted it since it was read.
        if (commentRepository.rewrite(id, body) == 0) throw CommentNotFoundException(id)
        announce(COMMENT_EDITED, id, user)
    }

    /** Removes the text of comment [id], which [user] wrote or, as the admin, may remove. */
    @ObservedWrite("comment.delete")
    @Transactional
    fun delete(
        id: Long,
        user: SignedInUser,
    ) {
        val comment = commentToChange(id, user)
        if (!user.admin && comment.user?.id != user.userId) throw NotCommenterException()
        commentRepository.erase(id)
    }

    /**
     * Comment [id] for a change by [user]: locks the user's row, as every comment write does. A deleted comment and one
     * on a hidden post do not exist.
     */
    private fun commentToChange(
        id: Long,
        user: SignedInUser,
    ): Comment {
        observationRegistry.describeWrite(userId = user.userId)
        observationRegistry.currentObservation?.highCardinalityKeyValue("comment.id", id.toString())
        commenters.lock(user.userId)
        return commentRepository
            .findByIdAndDeletedAtIsNull(id)
            ?.takeIf { postRepository.existsByItemIdAndVisibleTrue(it.itemId) }
            ?: throw CommentNotFoundException(id)
    }

    /** The owner is not told about what the admin writes. */
    private fun announce(
        type: String,
        id: Long,
        user: SignedInUser,
    ) {
        if (!user.admin) outbox.append(type, CommentEvent(id))
    }

    private fun checkRateLimit(user: SignedInUser) {
        if (user.admin) return
        commentRepository.secondsUntilAllowed(user.userId)?.let { throw RateLimitedException(it) }
    }

    private fun checkEditInterval(
        id: Long,
        user: SignedInUser,
    ) {
        if (user.admin) return
        commentRepository.secondsUntilEditable(id)?.let {
            throw RateLimitedException(it, "This comment was edited a moment ago")
        }
    }

    private fun threadsOf(
        comments: List<Comment>,
        viewer: SignedInUser?,
    ): List<CommentThread> {
        val described = commenterDescriptions.describe(comments.mapNotNull { it.user }, viewer)
        val byId = comments.associateBy { it.id }
        val replies = comments.filter { it.threadId != null }.groupBy { it.threadId }

        fun response(comment: Comment) = response(comment, comment.replyToId?.let(byId::get), viewer, described)
        // A deleted reply is not shown, and a deleted top-level comment only holds the place above replies.
        return comments
            .filter { it.threadId == null }
            .mapNotNull { top ->
                val shown = replies[top.id].orEmpty().filter { it.deletedAt == null }
                if (top.deletedAt != null && shown.isEmpty()) {
                    null
                } else {
                    CommentThread(response(top), shown.map(::response))
                }
            }
    }

    private fun response(
        comment: Comment,
        answered: Comment?,
        viewer: SignedInUser?,
        described: Map<Long, Commenter>,
    ): CommentResponse {
        val user = comment.user.takeIf { comment.deletedAt == null }
        return CommentResponse(
            id = checkNotNull(comment.id),
            body = comment.body,
            commenter = user?.let { described.getValue(checkNotNull(it.id)) },
            createdAt = checkNotNull(comment.createdAt),
            editedAt = comment.editedAt.takeIf { comment.deletedAt == null },
            // Only a reply to a reply says whom it answers, and not once that comment is deleted.
            replyingTo = answered?.takeIf { it.threadId != null && it.deletedAt == null }?.user?.displayName,
            mine = viewer != null && user?.id == viewer.userId,
        )
    }
}
