package dev.ktblog.api.entity

import dev.ktblog.api.domain.StackGroup
import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.Id
import jakarta.persistence.Table
import org.hibernate.annotations.JdbcTypeCode
import org.hibernate.type.SqlTypes

/** The About page as readers see it; it is always public. */
@Entity
@Table(name = "about_page")
class AboutPage(
    @Id
    @Column(name = "item_id")
    val itemId: Long,
    body: String,
    stack: List<StackGroup>,
) {
    @Column(nullable = false)
    var body: String = body
        protected set

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false)
    var stack: List<StackGroup> = stack
        protected set

    fun publish(
        body: String,
        stack: List<StackGroup>,
    ) {
        this.body = body
        this.stack = stack
    }
}
