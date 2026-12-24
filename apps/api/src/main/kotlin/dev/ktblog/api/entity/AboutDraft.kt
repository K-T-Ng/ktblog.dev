package dev.ktblog.api.entity

import dev.ktblog.api.domain.StackGroup
import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.Id
import jakarta.persistence.Table
import org.hibernate.annotations.JdbcTypeCode
import org.hibernate.type.SqlTypes

/** The working copy of the About page, which only the admin sees (ADR 0011). */
@Entity
@Table(name = "about_draft")
class AboutDraft(
    // The content item this is the working copy of.
    @Id
    @Column(name = "item_id")
    val itemId: Long,
) {
    @Column(nullable = false)
    var body: String = ""
        protected set

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false)
    var stack: List<StackGroup> = emptyList()
        protected set

    fun write(
        body: String,
        stack: List<StackGroup>,
    ) {
        this.body = body
        this.stack = stack
    }

    fun holds(
        body: String,
        stack: List<StackGroup>,
    ): Boolean = this.body == body && this.stack == stack
}
