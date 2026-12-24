package dev.ktblog.api.service

import dev.ktblog.api.domain.ContentKind
import dev.ktblog.api.domain.MoveDirection
import dev.ktblog.api.dto.AdminProjectPage
import dev.ktblog.api.dto.AdminProjectResponse
import dev.ktblog.api.dto.AdminProjectSummaryResponse
import dev.ktblog.api.dto.CreatedProjectResponse
import dev.ktblog.api.dto.SaveProjectDraftRequest
import dev.ktblog.api.dto.SavedDraftResponse
import dev.ktblog.api.entity.ContentItem
import dev.ktblog.api.entity.ProjectDraft
import dev.ktblog.api.exception.ContentItemNotFoundException
import dev.ktblog.api.repository.ContentItemRepository
import dev.ktblog.api.repository.ProjectDraftRepository
import io.micrometer.observation.ObservationRegistry
import org.springframework.data.domain.PageRequest
import org.springframework.data.repository.findByIdOrNull
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Isolation
import org.springframework.transaction.annotation.Transactional
import java.util.UUID

/** The working copies of projects (ADR 0011). */
@Service
class ProjectDraftService(
    private val projectDraftRepository: ProjectDraftRepository,
    private val contentItemRepository: ContentItemRepository,
    private val draftSaver: DraftSaver,
    private val observationRegistry: ObservationRegistry,
) {
    @ObservedWrite("content.create")
    @Transactional
    fun create(userId: Long): CreatedProjectResponse {
        contentItemRepository.lockProjectOrder()
        val position = contentItemRepository.lastPosition() + 1
        val item = contentItemRepository.save(ContentItem(ContentKind.PROJECT, position))
        val itemId = checkNotNull(item.id)
        observationRegistry.describeWrite(contentKind = item.kind.value, itemId = itemId, userId = userId)
        projectDraftRepository.save(ProjectDraft(itemId))
        return CreatedProjectResponse(itemId)
    }

    @ObservedWrite("content.save")
    @Transactional
    fun save(
        itemId: Long,
        token: UUID,
        request: SaveProjectDraftRequest,
        userId: Long,
    ): SavedDraftResponse {
        observationRegistry.describeWrite(itemId = itemId, userId = userId)
        val item =
            with(request) {
                draftSaver.save(
                    itemId = itemId,
                    token = token,
                    revision = revision,
                    draft = { projectDraftRepository.findByIdOrNull(itemId) },
                    holds = { it.holds(name, summary, description, techTags, links) },
                    write = { it.write(name, summary, description, techTags, links) },
                )
            }
        return SavedDraftResponse(item.revision, checkNotNull(projectDraftRepository.findState(itemId)).status)
    }

    // Needs no edit lock: the order is not part of a working copy. At either end there is nothing to do.
    @ObservedWrite("project.move")
    @Transactional
    fun move(
        itemId: Long,
        direction: MoveDirection,
        userId: Long,
    ) {
        observationRegistry.describeWrite(contentKind = ContentKind.PROJECT.value, itemId = itemId, userId = userId)
        val ordered =
            contentItemRepository.findProjectsForUpdate().sortedWith(compareBy({ it.position }, { it.id }))
        val index = ordered.indexOfFirst { it.id == itemId }
        if (index < 0) throw ContentItemNotFoundException(itemId)
        val neighbour =
            when (direction) {
                MoveDirection.UP -> ordered.getOrNull(index - 1)
                MoveDirection.DOWN -> ordered.getOrNull(index + 1)
            }
        neighbour?.let(ordered[index]::swapPositionWith)
    }

    @Transactional(readOnly = true)
    fun list(
        page: Int,
        size: Int,
    ): AdminProjectPage =
        observationRegistry.observeOperation("projects.admin.list") {
            val result = projectDraftRepository.findStates(PageRequest.of(page, size))
            AdminProjectPage(
                items =
                    result.content.map { AdminProjectSummaryResponse(it.itemId, it.name, it.status, it.changedAt) },
                page = result.number,
                size = result.size,
                totalItems = result.totalElements,
                totalPages = result.totalPages,
            )
        }

    // One snapshot, so that the revision belongs to the fields even while another tab saves.
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    fun get(itemId: Long): AdminProjectResponse =
        observationRegistry.observeOperation("projects.admin.get") {
            val state = projectDraftRepository.findState(itemId) ?: throw ContentItemNotFoundException(itemId)
            val draft = projectDraftRepository.getReferenceById(itemId)
            AdminProjectResponse(
                id = itemId,
                name = draft.name,
                summary = draft.summary,
                description = draft.description,
                techTags = draft.techTags,
                links = draft.links,
                revision = state.revision,
                status = state.status,
                changedAt = state.changedAt,
            )
        }
}
