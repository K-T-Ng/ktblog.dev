package dev.ktblog.api.service

import dev.ktblog.api.dto.ProjectPage
import dev.ktblog.api.dto.ProjectResponse
import dev.ktblog.api.entity.Project
import dev.ktblog.api.repository.ProjectRepository
import org.springframework.data.domain.PageRequest
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

@Service
class ProjectService(
    private val projectRepository: ProjectRepository,
) {
    @ObservedRead("projects.list")
    @Transactional(readOnly = true)
    fun list(
        page: Int,
        size: Int,
    ): ProjectPage {
        val result = projectRepository.findVisible(PageRequest.of(page, size))
        return ProjectPage(
            items = result.content.map { it.toResponse() },
            page = result.number,
            size = result.size,
            totalItems = result.totalElements,
            totalPages = result.totalPages,
        )
    }

    private fun Project.toResponse() = ProjectResponse(name, summary, description, techTags, links)
}
