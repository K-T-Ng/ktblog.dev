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
    title: String,
    @Column(nullable = false)
    val slug: String,
    summary: String,
    body: String,
    @Column(name = "published_at", nullable = false)
    val publishedAt: Instant,
    visible: Boolean,
    updatedAt: Instant?,
) {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    val id: Long? = null

    @Column(nullable = false)
    var title: String = title
        protected set

    @Column(nullable = false)
    var summary: String = summary
        protected set

    @Column(nullable = false)
    var body: String = body
        protected set

    @Column(nullable = false)
    var visible: Boolean = visible
        protected set

    /** When a publish last changed the content; null as long as it is what was first published. */
    @Column(name = "updated_at")
    var updatedAt: Instant? = updatedAt
        protected set

    /** Makes the post public with this content. The slug and the first publish date stay. */
    fun publish(
        title: String,
        summary: String,
        body: String,
        time: Instant,
    ) {
        if (this.title != title || this.summary != summary || this.body != body) {
            this.title = title
            this.summary = summary
            this.body = body
            updatedAt = time
        }
        visible = true
    }

    fun hide() {
        visible = false
    }
}
