package dev.ktblog.api.repository

import dev.ktblog.api.entity.ContentItem
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Query
import java.time.Instant

interface ContentItemRepository : JpaRepository<ContentItem, Long> {
    /** Locks the row until the transaction ends, which serialises all writes to the item. */
    @Query("SELECT * FROM content_items WHERE id = :id FOR UPDATE", nativeQuery = true)
    fun findForUpdate(id: Long): ContentItem?

    /** The database clock now; `now()` would be the start of the transaction, before any wait for a row lock. */
    @Query("SELECT clock_timestamp()", nativeQuery = true)
    fun clockTimestamp(): Instant
}
