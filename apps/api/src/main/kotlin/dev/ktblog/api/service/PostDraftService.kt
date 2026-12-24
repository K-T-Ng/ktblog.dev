package dev.ktblog.api.service

import dev.ktblog.api.domain.ContentKind
import dev.ktblog.api.dto.AdminPostPage
import dev.ktblog.api.dto.AdminPostResponse
import dev.ktblog.api.dto.AdminPostSummaryResponse
import dev.ktblog.api.dto.CreatedPostResponse
import dev.ktblog.api.dto.SavePostDraftRequest
import dev.ktblog.api.dto.SavedDraftResponse
import dev.ktblog.api.entity.ContentItem
import dev.ktblog.api.entity.PostDraft
import dev.ktblog.api.exception.ActionNotAllowedException
import dev.ktblog.api.exception.ContentItemNotFoundException
import dev.ktblog.api.exception.RevisionConflictException
import dev.ktblog.api.repository.ContentItemRepository
import dev.ktblog.api.repository.PostDraftRepository
import dev.ktblog.api.repository.PostRepository
import dev.ktblog.api.repository.PostState
import io.micrometer.observation.ObservationRegistry
import org.springframework.data.domain.PageRequest
import org.springframework.data.repository.findByIdOrNull
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Isolation
import org.springframework.transaction.annotation.Transactional
import java.util.UUID

/** The working copies of posts (ADR 0011). */
@Service
class PostDraftService(
    private val postDraftRepository: PostDraftRepository,
    private val postRepository: PostRepository,
    private val contentItemRepository: ContentItemRepository,
    private val editLockService: EditLockService,
    private val observationRegistry: ObservationRegistry,
) {
    @ObservedWrite("content.create")
    @Transactional
    fun create(userId: Long): CreatedPostResponse {
        val item = contentItemRepository.save(ContentItem(ContentKind.POST))
        val itemId = checkNotNull(item.id)
        observationRegistry.describeWrite(contentKind = item.kind.value, itemId = itemId, userId = userId)
        postDraftRepository.save(PostDraft(itemId))
        return CreatedPostResponse(itemId)
    }

    @ObservedWrite("content.save")
    @Transactional
    fun save(
        itemId: Long,
        token: UUID,
        request: SavePostDraftRequest,
        userId: Long,
    ): SavedDraftResponse {
        observationRegistry.describeWrite(itemId = itemId, userId = userId)
        val item = editLockService.requireHeld(itemId, token)
        val draft = postDraftRepository.findByIdOrNull(itemId) ?: throw ContentItemNotFoundException(itemId)
        with(request) {
            // The same save again, because its response was lost.
            val repeated = revision == item.revision - 1 && draft.holds(title, slug, summary, body)
            if (!repeated) {
                if (revision != item.revision) throw RevisionConflictException()
                requireAllowedSlug(itemId, slug)
                draft.write(title, slug, summary, body)
                item.recordChangeAt(contentItemRepository.clockTimestamp())
            }
        }
        editLockService.lease(item, token)
        observationRegistry.describeWrite(revision = item.revision)
        return SavedDraftResponse(item.revision, checkNotNull(postDraftRepository.findState(itemId)).status)
    }

    private fun requireAllowedSlug(
        itemId: Long,
        slug: String,
    ) {
        val fixedSlug = postRepository.findByItemId(itemId)?.slug ?: return
        if (slug != fixedSlug) throw ActionNotAllowedException("The slug cannot change after the first publish")
    }

    @Transactional(readOnly = true)
    fun list(
        page: Int,
        size: Int,
    ): AdminPostPage =
        observationRegistry.observeOperation("posts.admin.list") {
            val result = postDraftRepository.findStates(PageRequest.of(page, size))
            AdminPostPage(
                items = result.content.map { it.toSummaryResponse() },
                page = result.number,
                size = result.size,
                totalItems = result.totalElements,
                totalPages = result.totalPages,
            )
        }

    // One snapshot, so that the revision belongs to the text even while another tab saves.
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    fun get(itemId: Long): AdminPostResponse =
        observationRegistry.observeOperation("posts.admin.get") {
            val state = postDraftRepository.findState(itemId) ?: throw ContentItemNotFoundException(itemId)
            val draft = postDraftRepository.getReferenceById(itemId)
            AdminPostResponse(
                id = itemId,
                title = draft.title,
                slug = draft.slug,
                summary = draft.summary,
                body = draft.body,
                revision = state.revision,
                status = state.status,
                slugFixed = state.publishedAt != null,
                publishedAt = state.publishedAt,
                updatedAt = state.updatedAt,
                changedAt = state.changedAt,
            )
        }

    private fun PostState.toSummaryResponse() =
        AdminPostSummaryResponse(itemId, title, status, publishedAt, updatedAt, changedAt)
}
