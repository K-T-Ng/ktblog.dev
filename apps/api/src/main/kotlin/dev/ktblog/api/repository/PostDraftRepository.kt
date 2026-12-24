package dev.ktblog.api.repository

import dev.ktblog.api.entity.PostDraft
import org.springframework.data.domain.Page
import org.springframework.data.domain.Pageable
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Query

/** Compared in the database, so that reading a status never loads two bodies. */
private const val SELECT_STATE = """
    SELECT new dev.ktblog.api.repository.PostState(
        c.id, d.title, c.revision, c.updatedAt, p.publishedAt, p.updatedAt, p.visible,
        CASE WHEN d.title = p.title AND d.slug = p.slug AND d.summary = p.summary AND d.body = p.body
            THEN true ELSE false END)
    FROM PostDraft d
    JOIN ContentItem c ON c.id = d.itemId
    LEFT JOIN Post p ON p.itemId = d.itemId
"""

interface PostDraftRepository : JpaRepository<PostDraft, Long> {
    @Query("$SELECT_STATE WHERE d.itemId = :itemId")
    fun findState(itemId: Long): PostState?

    /** The last changed post first. */
    @Query("$SELECT_STATE ORDER BY c.updatedAt DESC, c.id DESC", countQuery = "SELECT COUNT(d) FROM PostDraft d")
    fun findStates(pageable: Pageable): Page<PostState>
}
