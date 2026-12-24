package dev.ktblog.api.entity

import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.Id
import jakarta.persistence.Table
import org.hibernate.annotations.JdbcTypeCode
import org.hibernate.type.SqlTypes

/** The working copy of a project, which only the admin sees (ADR 0011). */
@Entity
@Table(name = "project_drafts")
class ProjectDraft(
    // The content item this is the working copy of.
    @Id
    @Column(name = "item_id")
    val itemId: Long,
) {
    @Column(nullable = false)
    var name: String = ""
        protected set

    @Column(nullable = false)
    var summary: String = ""
        protected set

    @Column(nullable = false)
    var description: String = ""
        protected set

    @JdbcTypeCode(SqlTypes.ARRAY)
    @Column(name = "tech_tags", nullable = false)
    var techTags: List<String> = emptyList()
        protected set

    @JdbcTypeCode(SqlTypes.ARRAY)
    @Column(nullable = false)
    var links: List<String> = emptyList()
        protected set

    fun write(
        name: String,
        summary: String,
        description: String,
        techTags: List<String>,
        links: List<String>,
    ) {
        this.name = name
        this.summary = summary
        this.description = description
        this.techTags = techTags
        this.links = links
    }

    fun holds(
        name: String,
        summary: String,
        description: String,
        techTags: List<String>,
        links: List<String>,
    ): Boolean =
        this.name == name &&
            this.summary == summary &&
            this.description == description &&
            this.techTags == techTags &&
            this.links == links
}
