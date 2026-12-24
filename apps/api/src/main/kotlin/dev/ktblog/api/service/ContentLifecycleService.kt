package dev.ktblog.api.service

import dev.ktblog.api.domain.ContentStatus
import dev.ktblog.api.dto.ContentStateResponse
import dev.ktblog.api.dto.SavedDraftResponse
import dev.ktblog.api.entity.ContentItem
import dev.ktblog.api.exception.ActionNotAllowedException
import dev.ktblog.api.exception.PublishInvalidException
import dev.ktblog.api.exception.RevisionConflictException
import dev.ktblog.api.repository.ContentItemRepository
import io.micrometer.observation.ObservationRegistry
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.util.UUID

/** How an item goes from draft to public and back, the same for every kind (ADR 0011). */
@Service
class ContentLifecycleService(
    private val editLockService: EditLockService,
    private val contentItemRepository: ContentItemRepository,
    private val observationRegistry: ObservationRegistry,
    handlers: List<ContentKindHandler>,
) {
    private val handlers = handlers.associateBy { it.kind }

    @ObservedWrite("content.publish")
    @Transactional
    fun publish(
        itemId: Long,
        token: UUID,
        revision: Long,
        userId: Long,
    ): ContentStateResponse {
        observationRegistry.describeWrite(itemId = itemId, revision = revision, userId = userId)
        val item = editLockService.requireHeld(itemId, token)
        if (revision != item.revision) throw RevisionConflictException()
        val handler = handlerFor(item)
        val errors = handler.validateForPublish(itemId)
        if (errors.isNotEmpty()) throw PublishInvalidException(errors)
        val dates = handler.copyToPublished(itemId, contentItemRepository.clockTimestamp())
        return ContentStateResponse(ContentStatus.PUBLISHED, dates.publishedAt, dates.updatedAt)
    }

    @ObservedWrite("content.unpublish")
    @Transactional
    fun unpublish(
        itemId: Long,
        token: UUID,
        userId: Long,
    ): ContentStateResponse {
        observationRegistry.describeWrite(itemId = itemId, userId = userId)
        val item = editLockService.requireHeld(itemId, token)
        observationRegistry.describeWrite(revision = item.revision)
        val handler = handlerFor(item)
        if (!handler.isPublic(itemId)) throw ActionNotAllowedException("Only a public item can be unpublished")
        val dates = handler.hide(itemId)
        return ContentStateResponse(ContentStatus.DRAFT, dates.publishedAt, dates.updatedAt)
    }

    @ObservedWrite("content.discard")
    @Transactional
    fun discard(
        itemId: Long,
        token: UUID,
        userId: Long,
    ): SavedDraftResponse {
        observationRegistry.describeWrite(itemId = itemId, userId = userId)
        val item = editLockService.requireHeld(itemId, token)
        val handler = handlerFor(item)
        if (!handler.isPublic(itemId)) throw ActionNotAllowedException("Only a public item has changes to discard")
        handler.copyToWorking(itemId)
        item.recordChangeAt(contentItemRepository.clockTimestamp())
        observationRegistry.describeWrite(revision = item.revision)
        return SavedDraftResponse(item.revision, ContentStatus.PUBLISHED)
    }

    @ObservedWrite("content.delete")
    @Transactional
    fun delete(
        itemId: Long,
        token: UUID,
        userId: Long,
    ) {
        observationRegistry.describeWrite(itemId = itemId, userId = userId)
        val item = editLockService.requireHeld(itemId, token)
        observationRegistry.describeWrite(revision = item.revision)
        if (handlerFor(item).isPublic(itemId)) throw ActionNotAllowedException("Unpublish the item before deleting it")
        // The database deletes everything that belongs to the item.
        contentItemRepository.delete(item)
    }

    private fun handlerFor(item: ContentItem): ContentKindHandler = checkNotNull(handlers[item.kind])
}
