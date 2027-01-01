package dev.ktblog.api.entity

import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.FetchType
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.JoinColumn
import jakarta.persistence.ManyToOne
import jakarta.persistence.Table
import java.time.Instant

@Entity
@Table(name = "comments")
class Comment(
    @Column(name = "item_id", nullable = false)
    val itemId: Long,
    /** Null once the commenter's user is gone, which leaves only deleted comments. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id")
    val user: User?,
    /** The top-level comment of the thread; null for a top-level comment itself. */
    @Column(name = "thread_id")
    val threadId: Long?,
    @Column(name = "reply_to_id")
    val replyToId: Long?,
    /** Null once deleted. */
    @Column
    val body: String?,
) {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    val id: Long? = null

    /** The database sets it on insert. */
    @Column(name = "created_at", nullable = false, insertable = false, updatable = false)
    val createdAt: Instant? = null

    @Column(name = "edited_at", insertable = false)
    val editedAt: Instant? = null

    @Column(name = "deleted_at", insertable = false)
    val deletedAt: Instant? = null
}
