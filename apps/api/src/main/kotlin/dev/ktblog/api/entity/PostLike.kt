package dev.ktblog.api.entity

import jakarta.persistence.Column
import jakarta.persistence.Embeddable
import jakarta.persistence.EmbeddedId
import jakarta.persistence.Entity
import jakarta.persistence.Table
import java.io.Serializable

/** A user's single mark on a post; the database sets when it was made. */
@Entity
@Table(name = "post_likes")
class PostLike(
    @EmbeddedId
    val id: PostLikeId,
)

@Embeddable
data class PostLikeId(
    @Column(name = "item_id")
    val itemId: Long,
    @Column(name = "user_id")
    val userId: Long,
) : Serializable {
    companion object {
        private const val serialVersionUID = 1L
    }
}
