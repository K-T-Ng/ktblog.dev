package dev.ktblog.api.repository

import dev.ktblog.api.entity.Post
import org.springframework.data.domain.Page
import org.springframework.data.domain.Pageable
import org.springframework.data.jpa.repository.JpaRepository

interface PostRepository : JpaRepository<Post, Long> {
    fun findByItemId(itemId: Long): Post?

    fun findByVisibleTrue(pageable: Pageable): Page<Post>

    fun findBySlugAndVisibleTrue(slug: String): Post?

    fun existsByItemIdAndVisibleTrue(itemId: Long): Boolean
}
