package dev.ktblog.api.repository

import dev.ktblog.api.entity.Comment
import org.springframework.data.domain.Page
import org.springframework.data.domain.Pageable
import org.springframework.data.jpa.repository.Query
import org.springframework.data.repository.Repository

/** Reads of the comments across all posts. */
interface AdminCommentRepository : Repository<Comment, Long> {
    /** The comments of all posts that are not deleted, newest first. */
    @Query(
        """
        SELECT c.id AS id, c.body AS body, c.createdAt AS createdAt, c.editedAt AS editedAt,
            p.slug AS postSlug, p.title AS postTitle, p.visible AS postVisible,
            u.id AS userId, u.displayName AS displayName, u.avatarUrl AS avatarUrl,
            u.provider AS provider, u.providerUserId AS providerUserId,
            CASE WHEN b.id IS NULL THEN FALSE ELSE TRUE END AS banned
        FROM Comment c
        JOIN c.user u
        JOIN Post p ON p.itemId = c.itemId
        LEFT JOIN Ban b ON b.provider = u.provider AND b.providerUserId = u.providerUserId
        WHERE c.deletedAt IS NULL
        ORDER BY c.createdAt DESC, c.id DESC
        """,
        countQuery = "SELECT COUNT(c) FROM Comment c JOIN Post p ON p.itemId = c.itemId WHERE c.deletedAt IS NULL",
    )
    fun findNewest(pageable: Pageable): Page<AdminCommentState>
}
