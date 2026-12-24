package dev.ktblog.api.service

import dev.ktblog.api.domain.ContentKind
import dev.ktblog.api.dto.FieldError
import java.time.Instant

/**
 * What differs per kind of content in the life of an item. [ContentLifecycleService] calls it with the item's row
 * locked, inside its transaction.
 */
interface ContentKindHandler {
    val kind: ContentKind

    /** Whether readers see the item. */
    fun isPublic(itemId: Long): Boolean

    fun validateForPublish(itemId: Long): List<FieldError>

    /** Makes the working copy the public version, as of [time] if that changes what was published before. */
    fun copyToPublished(
        itemId: Long,
        time: Instant,
    ): PublicationDates

    /** Overwrites the working copy of a public item with what readers see. */
    fun copyToWorking(itemId: Long)

    /** Hides a public item from readers. */
    fun hide(itemId: Long): PublicationDates
}

/** The dates readers are told; only posts have them. */
data class PublicationDates(
    val publishedAt: Instant?,
    val updatedAt: Instant?,
)

/** For the kinds that tell readers no dates. */
internal val NO_DATES = PublicationDates(publishedAt = null, updatedAt = null)
