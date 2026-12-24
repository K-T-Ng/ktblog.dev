package dev.ktblog.api.entity

import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.Id
import jakarta.persistence.Table

/** The working copy of a post, which only the admin sees (ADR 0011). */
@Entity
@Table(name = "post_drafts")
class PostDraft(
    // The content item this is the working copy of.
    @Id
    @Column(name = "item_id")
    val itemId: Long,
) {
    @Column(nullable = false)
    var title: String = ""
        protected set

    @Column(nullable = false)
    var slug: String = ""
        protected set

    @Column(nullable = false)
    var summary: String = ""
        protected set

    @Column(nullable = false)
    var body: String = ""
        protected set

    fun write(
        title: String,
        slug: String,
        summary: String,
        body: String,
    ) {
        this.title = title
        this.slug = slug
        this.summary = summary
        this.body = body
    }

    fun holds(
        title: String,
        slug: String,
        summary: String,
        body: String,
    ): Boolean = this.title == title && this.slug == slug && this.summary == summary && this.body == body
}
