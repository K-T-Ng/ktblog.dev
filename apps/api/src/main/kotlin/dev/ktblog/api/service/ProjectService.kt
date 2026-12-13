package dev.ktblog.api.service

import dev.ktblog.api.dto.ProjectPage
import dev.ktblog.api.dto.ProjectResponse
import dev.ktblog.api.entity.Project
import dev.ktblog.api.repository.ProjectRepository
import io.micrometer.observation.Observation
import io.micrometer.observation.ObservationRegistry
import org.springframework.data.domain.PageRequest
import org.springframework.data.domain.Sort
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

@Service
class ProjectService(
    private val projectRepository: ProjectRepository,
    private val observationRegistry: ObservationRegistry,
) {
    @Transactional(readOnly = true)
    fun list(
        page: Int,
        size: Int,
    ): ProjectPage =
        Observation.createNotStarted("projects.list", observationRegistry).observe<ProjectPage> {
            val pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.ASC, "sortOrder", "id"))
            val result = projectRepository.findAll(pageable)
            ProjectPage(
                items = result.content.map { it.toResponse() },
                page = result.number,
                size = result.size,
                totalItems = result.totalElements,
                totalPages = result.totalPages,
            )
        }

    private fun Project.toResponse() = ProjectResponse(name, summary, description, techTags, links)
}
