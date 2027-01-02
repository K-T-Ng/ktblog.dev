package dev.ktblog.api.repository

import dev.ktblog.api.entity.Comment
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Modifying
import org.springframework.data.jpa.repository.Query
import org.springframework.data.repository.query.Param

interface CommentRepository : JpaRepository<Comment, Long> {
    /** The ids of the top-level comments of an item that are shown, oldest first: not deleted, or with replies left. */
    @Query(
        """
        SELECT c.id FROM Comment c
        WHERE c.itemId = :itemId AND c.threadId IS NULL AND (
            c.deletedAt IS NULL
            OR EXISTS (SELECT 1 FROM Comment r WHERE r.threadId = c.id AND r.deletedAt IS NULL)
        )
        ORDER BY c.id
        """,
    )
    fun findThreadIds(
        @Param("itemId") itemId: Long,
    ): List<Long>

    /** All comments of the threads up to [lastThreadId], with their commenters, oldest first. */
    @Query(
        """
        SELECT c FROM Comment c LEFT JOIN FETCH c.user
        WHERE c.itemId = :itemId AND COALESCE(c.threadId, c.id) <= :lastThreadId
        ORDER BY c.id
        """,
    )
    fun findThreadsUpTo(
        @Param("itemId") itemId: Long,
        @Param("lastThreadId") lastThreadId: Long,
    ): List<Comment>

    fun findByIdAndItemId(
        id: Long,
        itemId: Long,
    ): Comment?

    fun findByIdAndDeletedAtIsNull(id: Long): Comment?

    /** Replaces the text and marks the comment as edited. Does nothing to a deleted comment. */
    @Modifying
    @Query(
        "UPDATE Comment c SET c.body = :body, c.editedAt = CURRENT_TIMESTAMP WHERE c.id = :id AND c.deletedAt IS NULL",
    )
    fun rewrite(
        @Param("id") id: Long,
        @Param("body") body: String,
    ): Int

    /**
     * How long until comment [id] may be edited again, 30 seconds after its last edit, rounded up; null when it may be
     * now. Measured with the database clock.
     */
    @Query(
        """
        SELECT CAST(ceil(extract(epoch FROM edited_at + INTERVAL '30 seconds' - now())) AS bigint) FROM comments
        WHERE id = :id AND edited_at > now() - INTERVAL '30 seconds'
        """,
        nativeQuery = true,
    )
    fun secondsUntilEditable(
        @Param("id") id: Long,
    ): Long?

    /** Removes the text for good; the row stays. Does nothing to a comment that is already deleted. */
    @Modifying
    @Query(
        "UPDATE Comment c SET c.body = NULL, c.deletedAt = CURRENT_TIMESTAMP WHERE c.id = :id AND c.deletedAt IS NULL",
    )
    fun erase(
        @Param("id") id: Long,
    ): Int

    /** [erase] for every comment of [userId]. */
    @Modifying
    @Query(
        "UPDATE Comment c SET c.body = NULL, c.deletedAt = CURRENT_TIMESTAMP " +
            "WHERE c.user.id = :userId AND c.deletedAt IS NULL",
    )
    fun eraseAllOfUser(
        @Param("userId") userId: Long,
    )

    fun countByItemIdAndDeletedAtIsNull(itemId: Long): Long

    /**
     * How long until [userId] may post again, rounded up; null while under both limits of 5 comments in 10 minutes
     * and 20 in 24 hours. Deleted comments count. Everything is measured with the database clock.
     */
    @Query(
        """
        SELECT CAST(ceil(extract(epoch FROM max(free_at) - now())) AS bigint) FROM (
            (SELECT created_at + INTERVAL '10 minutes' AS free_at FROM comments
             WHERE user_id = :userId AND created_at > now() - INTERVAL '10 minutes'
             ORDER BY created_at DESC OFFSET 4 LIMIT 1)
            UNION ALL
            (SELECT created_at + INTERVAL '24 hours' FROM comments
             WHERE user_id = :userId AND created_at > now() - INTERVAL '24 hours'
             ORDER BY created_at DESC OFFSET 19 LIMIT 1)
        ) AS limits
        """,
        nativeQuery = true,
    )
    fun secondsUntilAllowed(
        @Param("userId") userId: Long,
    ): Long?
}
