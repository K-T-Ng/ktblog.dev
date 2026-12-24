package dev.ktblog.api.entity

import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.Table
import java.time.Instant

@Entity
@Table(name = "posts")
@Suppress("LongParameterList") // One parameter per column.
class Post(
    // The content item this post is the published version of.
    @Column(name = "item_id", nullable = false)
    val itemId: Long,
    @Column(nullable = false)
    val title: String,
    @Column(nullable = false)
    val slug: String,
    @Column(nullable = false)
    val summary: String,
    @Column(nullable = false)
    val body: String,
    @Column(name = "published_at", nullable = false)
    val publishedAt: Instant,
    @Column(nullable = false)
    val visible: Boolean,
    @Column(name = "updated_at")
    val updatedAt: Instant?,
) {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    val id: Long? = null
}
