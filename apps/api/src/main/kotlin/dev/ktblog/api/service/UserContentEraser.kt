package dev.ktblog.api.service

import dev.ktblog.api.repository.CommentRepository
import dev.ktblog.api.repository.PostLikeRepository
import org.springframework.stereotype.Service

/** Removes what a user left under posts. */
@Service
class UserContentEraser(
    private val commentRepository: CommentRepository,
    private val postLikeRepository: PostLikeRepository,
) {
    /** Part of the caller's transaction, which holds the lock on the user's row. */
    fun erase(userId: Long) {
        commentRepository.eraseAllOfUser(userId)
        postLikeRepository.deleteAllOfUser(userId)
    }
}
