package dev.ktblog.api.service

import dev.ktblog.api.domain.ContentStatus
import dev.ktblog.api.dto.AdminAboutResponse
import dev.ktblog.api.dto.SaveAboutDraftRequest
import dev.ktblog.api.dto.SavedDraftResponse
import dev.ktblog.api.entity.AboutDraft
import dev.ktblog.api.repository.AboutDraftRepository
import dev.ktblog.api.repository.AboutPageRepository
import dev.ktblog.api.repository.ContentItemRepository
import io.micrometer.observation.ObservationRegistry
import org.springframework.data.repository.findByIdOrNull
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Isolation
import org.springframework.transaction.annotation.Transactional
import java.util.UUID

/** The working copy of the About page (ADR 0011). */
@Service
class AboutDraftService(
    private val aboutDraftRepository: AboutDraftRepository,
    private val aboutPageRepository: AboutPageRepository,
    private val contentItemRepository: ContentItemRepository,
    private val draftSaver: DraftSaver,
    private val observationRegistry: ObservationRegistry,
) {
    @ObservedWrite("content.save")
    @Transactional
    fun save(
        token: UUID,
        request: SaveAboutDraftRequest,
        userId: Long,
    ): SavedDraftResponse {
        val itemId = aboutDraftRepository.findItemId()
        observationRegistry.describeWrite(itemId = itemId, userId = userId)
        val stack = request.stack.toStack()
        val item =
            draftSaver.save(
                itemId = itemId,
                token = token,
                revision = request.revision,
                draft = { aboutDraftRepository.findByIdOrNull(itemId) },
                holds = { it.holds(request.introduction, stack) },
                write = { it.write(request.introduction, stack) },
            )
        return SavedDraftResponse(item.revision, status(aboutDraftRepository.getReferenceById(itemId)))
    }

    // One snapshot, so that the revision belongs to the fields even while another tab saves.
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    fun get(): AdminAboutResponse =
        observationRegistry.observeOperation("about.admin.get") {
            val draft = aboutDraftRepository.findAll().single()
            val item = contentItemRepository.getReferenceById(draft.itemId)
            AdminAboutResponse(
                id = draft.itemId,
                introduction = draft.body,
                stack = draft.stack.toDtos(),
                revision = item.revision,
                status = status(draft),
                changedAt = checkNotNull(item.updatedAt),
            )
        }

    private fun status(draft: AboutDraft): ContentStatus {
        val page = aboutPageRepository.getReferenceById(draft.itemId)
        return ContentStatus.of(public = true, matchesPublished = draft.holds(page.body, page.stack))
    }
}
