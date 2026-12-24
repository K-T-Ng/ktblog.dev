package dev.ktblog.api.entity

import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.Table
import org.hibernate.annotations.JdbcTypeCode
import org.hibernate.type.SqlTypes

@Entity
@Table(name = "projects")
@Suppress("LongParameterList") // One parameter per column.
class Project(
    // The content item this project is the published version of.
    @Column(name = "item_id", nullable = false)
    val itemId: Long,
    name: String,
    summary: String,
    description: String,
    techTags: List<String>,
    links: List<String>,
    visible: Boolean,
) {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    val id: Long? = null

    @Column(nullable = false)
    var name: String = name
        protected set

    @Column(nullable = false)
    var summary: String = summary
        protected set

    @Column(nullable = false)
    var description: String = description
        protected set

    @JdbcTypeCode(SqlTypes.ARRAY)
    @Column(name = "tech_tags", nullable = false)
    var techTags: List<String> = techTags
        protected set

    @JdbcTypeCode(SqlTypes.ARRAY)
    @Column(nullable = false)
    var links: List<String> = links
        protected set

    @Column(nullable = false)
    var visible: Boolean = visible
        protected set

    /** Makes the project public with this content. */
    fun publish(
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
        visible = true
    }

    fun hide() {
        visible = false
    }
}
