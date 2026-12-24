package dev.ktblog.api.repository

import dev.ktblog.api.entity.Project
import org.springframework.data.domain.Page
import org.springframework.data.domain.Pageable
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Query

interface ProjectRepository : JpaRepository<Project, Long> {
    fun findByItemId(itemId: Long): Project?

    /** The public projects in the order the admin gave them. */
    @Query(
        "SELECT p FROM Project p JOIN ContentItem c ON c.id = p.itemId WHERE p.visible ORDER BY c.position, c.id",
        countQuery = "SELECT COUNT(p) FROM Project p WHERE p.visible",
    )
    fun findVisible(pageable: Pageable): Page<Project>
}
