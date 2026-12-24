package dev.ktblog.api.service

import dev.ktblog.api.entity.ContentItem
import dev.ktblog.api.exception.ContentItemNotFoundException
import dev.ktblog.api.exception.RevisionConflictException
import dev.ktblog.api.repository.ContentItemRepository
import io.micrometer.observation.ObservationRegistry
import org.springframework.stereotype.Component
import java.util.UUID

/** How a working copy is saved, the same for every kind (ADR 0011). */
@Component
class DraftSaver(
    private val editLockService: EditLockService,
    private val contentItemRepository: ContentItemRepository,
    private val observationRegistry: ObservationRegistry,
) {
    /**
     * Applies [write] to the working copy that [draft] finds, unless it already [holds] these fields as the answer
     * to an earlier try was lost. Runs in the caller's transaction, which [EditLockService.requireHeld] insists on,
     * and returns the item with its new revision.
     */
    @Suppress("LongParameterList") // What differs per kind are the three functions.
    fun <D : Any> save(
        itemId: Long,
        token: UUID,
        revision: Long,
        draft: () -> D?,
        holds: (D) -> Boolean,
        write: (D) -> Unit,
    ): ContentItem {
        val item = editLockService.requireHeld(itemId, token)
        val workingCopy = draft() ?: throw ContentItemNotFoundException(itemId)
        if (revision != item.revision - 1 || !holds(workingCopy)) {
            if (revision != item.revision) throw RevisionConflictException()
            write(workingCopy)
            item.recordChangeAt(contentItemRepository.clockTimestamp())
        }
        editLockService.lease(item, token)
        observationRegistry.describeWrite(revision = item.revision)
        return item
    }
}
