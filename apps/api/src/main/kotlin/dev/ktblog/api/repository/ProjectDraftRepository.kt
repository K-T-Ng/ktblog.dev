package dev.ktblog.api.repository

import dev.ktblog.api.entity.ProjectDraft
import org.springframework.data.domain.Page
import org.springframework.data.domain.Pageable
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Query

private const val SELECT_STATE = """
    SELECT new dev.ktblog.api.repository.ProjectState(
        c.id, d.name, c.revision, c.updatedAt, p.visible,
        CASE WHEN d.name = p.name AND d.summary = p.summary AND d.description = p.description
            AND d.techTags = p.techTags AND d.links = p.links THEN true ELSE false END)
    FROM ProjectDraft d
    JOIN ContentItem c ON c.id = d.itemId
    LEFT JOIN Project p ON p.itemId = d.itemId
"""

interface ProjectDraftRepository : JpaRepository<ProjectDraft, Long> {
    @Query("$SELECT_STATE WHERE d.itemId = :itemId")
    fun findState(itemId: Long): ProjectState?

    /** In the order readers see, drafts included. */
    @Query("$SELECT_STATE ORDER BY c.position, c.id", countQuery = "SELECT COUNT(d) FROM ProjectDraft d")
    fun findStates(pageable: Pageable): Page<ProjectState>
}
