package dev.ktblog.api.repository

import dev.ktblog.api.entity.PostLike
import dev.ktblog.api.entity.PostLikeId
import org.springframework.data.jpa.repository.Modifying
import org.springframework.data.jpa.repository.Query
import org.springframework.data.repository.Repository
import org.springframework.data.repository.query.Param

interface PostLikeRepository : Repository<PostLike, PostLikeId> {
    fun countByIdItemId(itemId: Long): Long

    fun existsById(id: PostLikeId): Boolean

    /** One statement, so that two likes at once cannot collide. */
    @Modifying
    @Query(
        "INSERT INTO post_likes (item_id, user_id) VALUES (:itemId, :userId) ON CONFLICT DO NOTHING",
        nativeQuery = true,
    )
    fun insertIfAbsent(
        @Param("itemId") itemId: Long,
        @Param("userId") userId: Long,
    )

    @Modifying
    @Query("DELETE FROM PostLike l WHERE l.id = :id")
    fun deleteIfPresent(
        @Param("id") id: PostLikeId,
    )
}
