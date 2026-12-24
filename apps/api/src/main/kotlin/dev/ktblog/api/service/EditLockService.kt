package dev.ktblog.api.service

import dev.ktblog.api.dto.EditLockResponse
import dev.ktblog.api.entity.ContentItem
import dev.ktblog.api.exception.ContentItemNotFoundException
import dev.ktblog.api.exception.EditLockHeldException
import dev.ktblog.api.exception.EditLockLostException
import dev.ktblog.api.repository.ContentItemRepository
import io.micrometer.observation.ObservationRegistry
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.transaction.support.TransactionSynchronizationManager
import java.time.Duration
import java.util.UUID

/** The right of one browser tab to change one content item (ADR 0011). */
@Service
class EditLockService(
    private val contentItemRepository: ContentItemRepository,
    private val observationRegistry: ObservationRegistry,
) {
    @ObservedWrite("content.lock.acquire")
    @Transactional
    fun acquire(
        itemId: Long,
        takeOver: Boolean,
        userId: Long,
    ): EditLockResponse {
        observationRegistry.describeWrite(itemId = itemId, userId = userId, lockTakeover = takeOver)
        val item = lockRow(itemId)
        if (!takeOver && !item.isAcquirableAt(contentItemRepository.clockTimestamp())) throw EditLockHeldException()
        return lease(item, UUID.randomUUID())
    }

    @ObservedWrite("content.lock.renew")
    @Transactional
    fun renew(
        itemId: Long,
        token: UUID,
        userId: Long,
    ): EditLockResponse {
        observationRegistry.describeWrite(itemId = itemId, userId = userId)
        return lease(requireHeld(itemId, token), token)
    }

    @ObservedWrite("content.lock.release")
    @Transactional
    fun release(
        itemId: Long,
        token: UUID,
        userId: Long,
    ) {
        observationRegistry.describeWrite(itemId = itemId, userId = userId)
        val item = lockRow(itemId)
        if (item.isHeldBy(token)) item.unlock()
    }

    /**
     * For a write to the item: locks its row until the caller's transaction ends and checks that [token] still
     * holds the edit lock, even an expired one.
     */
    fun requireHeld(
        itemId: Long,
        token: UUID,
    ): ContentItem {
        check(TransactionSynchronizationManager.isActualTransactionActive()) {
            "The row lock would be gone at once without a transaction"
        }
        val item = lockRow(itemId)
        if (!item.isHeldBy(token)) throw EditLockLostException()
        return item
    }

    private fun lockRow(itemId: Long): ContentItem {
        val item = contentItemRepository.findForUpdate(itemId) ?: throw ContentItemNotFoundException(itemId)
        observationRegistry.describeWrite(contentKind = item.kind.value)
        return item
    }

    /** Gives [token] the lock on [item], whose row the caller has locked, for another lease from now. */
    fun lease(
        item: ContentItem,
        token: UUID,
    ): EditLockResponse {
        val expiresAt = contentItemRepository.clockTimestamp().plus(LEASE)
        item.lock(token, expiresAt)
        return EditLockResponse(token, expiresAt)
    }

    private companion object {
        val LEASE: Duration = Duration.ofMinutes(2)
    }
}
