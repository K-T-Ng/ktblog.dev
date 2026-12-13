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
class Project(
    @Column(nullable = false)
    val name: String,
    @Column(nullable = false)
    val summary: String,
    @Column(nullable = false)
    val description: String,
    @JdbcTypeCode(SqlTypes.ARRAY)
    @Column(name = "tech_tags", nullable = false)
    val techTags: List<String>,
    @JdbcTypeCode(SqlTypes.ARRAY)
    @Column(nullable = false)
    val links: List<String>,
    @Column(name = "sort_order", nullable = false)
    val sortOrder: Int,
) {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    val id: Long? = null
}
