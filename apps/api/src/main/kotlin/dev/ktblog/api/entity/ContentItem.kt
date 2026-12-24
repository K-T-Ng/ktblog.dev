package dev.ktblog.api.entity

import dev.ktblog.api.domain.ContentKind
import jakarta.persistence.Column
import jakarta.persistence.Convert
import jakarta.persistence.Entity
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.Table
import java.time.Instant
import java.util.UUID

/** What all kinds of content share. The edit lock is a lease on it (ADR 0011). */
@Entity
@Table(name = "content_items")
class ContentItem(
    @Convert(converter = ContentKindConverter::class)
    @Column(nullable = false)
    val kind: ContentKind,
    position: Int? = null,
) {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    val id: Long? = null

    /** The place of a project in the order readers see; other kinds have none. */
    @Column
    var position: Int? = position
        protected set

    /** The number of changes to the working copy. */
    @Column(nullable = false)
    var revision: Long = 0
        protected set

    /** When the working copy last changed; the database sets it on insert. */
    @Column(name = "updated_at", nullable = false, insertable = false)
    var updatedAt: Instant? = null
        protected set

    @Column(name = "lock_token")
    private var lockToken: UUID? = null

    @Column(name = "lock_expires_at")
    private var lockExpiresAt: Instant? = null

    /** An expired lock is still held by its token; it only means that others may acquire it. */
    fun isHeldBy(token: UUID): Boolean = lockToken == token

    fun isAcquirableAt(time: Instant): Boolean = lockExpiresAt?.isAfter(time) != true

    fun lock(
        token: UUID,
        expiresAt: Instant,
    ) {
        lockToken = token
        lockExpiresAt = expiresAt
    }

    fun recordChangeAt(time: Instant) {
        revision++
        updatedAt = time
    }

    fun swapPositionWith(other: ContentItem) {
        position = other.position.also { other.position = position }
    }

    fun unlock() {
        lockToken = null
        lockExpiresAt = null
    }
}
