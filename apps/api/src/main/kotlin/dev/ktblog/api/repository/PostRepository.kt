package dev.ktblog.api.repository

import dev.ktblog.api.entity.Post
import org.springframework.data.domain.Page
import org.springframework.data.domain.Pageable
import org.springframework.data.jpa.repository.JpaRepository
import java.time.Instant

interface PostRepository : JpaRepository<Post, Long> {
    fun findByPublishedAtLessThanEqual(
        now: Instant,
        pageable: Pageable,
    ): Page<Post>

    fun findBySlugAndPublishedAtLessThanEqual(
        slug: String,
        now: Instant,
    ): Post?
}
