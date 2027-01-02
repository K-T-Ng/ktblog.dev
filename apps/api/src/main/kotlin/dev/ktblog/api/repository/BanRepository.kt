package dev.ktblog.api.repository

import dev.ktblog.api.domain.Provider
import dev.ktblog.api.entity.Ban
import org.springframework.data.domain.Page
import org.springframework.data.domain.Pageable
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Modifying
import org.springframework.data.jpa.repository.Query
import org.springframework.data.repository.query.Param

interface BanRepository : JpaRepository<Ban, Long> {
    /** Keeps the ban an identity already has. */
    @Modifying
    @Query(
        """
        INSERT INTO bans (provider, provider_user_id)
        VALUES (:#{#provider.registrationId}, :providerUserId)
        ON CONFLICT DO NOTHING
        """,
        nativeQuery = true,
    )
    fun insertIfAbsent(
        @Param("provider") provider: Provider,
        @Param("providerUserId") providerUserId: String,
    )

    @Query(
        """
        SELECT EXISTS (
            SELECT 1 FROM bans b JOIN users u USING (provider, provider_user_id) WHERE u.id = :userId
        )
        """,
        nativeQuery = true,
    )
    fun existsForUser(
        @Param("userId") userId: Long,
    ): Boolean

    /** Those of [userIds] whose identity is banned. */
    @Query(
        """
        SELECT u.id FROM bans b JOIN users u USING (provider, provider_user_id) WHERE u.id IN (:userIds)
        """,
        nativeQuery = true,
    )
    fun findBannedUserIds(
        @Param("userIds") userIds: Collection<Long>,
    ): List<Long>

    @Query(
        """
        SELECT EXISTS (
            SELECT 1 FROM bans b JOIN users u USING (provider, provider_user_id)
            JOIN comments c ON c.user_id = u.id WHERE c.id = :commentId
        )
        """,
        nativeQuery = true,
    )
    fun existsForCommenter(
        @Param("commentId") commentId: Long,
    ): Boolean

    /** The newest first, each with the name of its user, if there still is one. */
    @Query(
        """
        SELECT b.id AS id, b.createdAt AS createdAt, b.provider AS provider, u.displayName AS displayName
        FROM Ban b LEFT JOIN User u ON u.provider = b.provider AND u.providerUserId = b.providerUserId
        ORDER BY b.createdAt DESC, b.id DESC
        """,
        countQuery = "SELECT COUNT(b) FROM Ban b",
    )
    fun findNewest(pageable: Pageable): Page<BanState>

    @Modifying
    @Query("DELETE FROM Ban b WHERE b.id = :id")
    fun deleteIfPresent(
        @Param("id") id: Long,
    ): Int
}
