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
class Post(
    @Column(nullable = false)
    val title: String,
    @Column(nullable = false)
    val slug: String,
    @Column(nullable = false)
    val summary: String,
    @Column(nullable = false)
    val body: String,
    @Column(name = "published_at")
    val publishedAt: Instant?,
) {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    val id: Long? = null
}
