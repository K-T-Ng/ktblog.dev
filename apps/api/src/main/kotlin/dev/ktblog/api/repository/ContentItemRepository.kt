package dev.ktblog.api.repository

import dev.ktblog.api.entity.ContentItem
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Modifying
import org.springframework.data.jpa.repository.Query
import java.time.Instant

interface ContentItemRepository : JpaRepository<ContentItem, Long> {
    /** Locks the row until the transaction ends, which serialises all writes to the item. */
    @Query("SELECT * FROM content_items WHERE id = :id FOR UPDATE", nativeQuery = true)
    fun findForUpdate(id: Long): ContentItem?

    /** Locks every project, always in the same order, so that concurrent moves wait instead of deadlocking. */
    @Query("SELECT * FROM content_items WHERE kind = 'project' ORDER BY id FOR UPDATE", nativeQuery = true)
    fun findProjectsForUpdate(): List<ContentItem>

    /**
     * Lets one creation of a project at a time read the last position and take the next. Until it commits, every
     * other write to `content_items` waits too, post saves and lock renewals included; reads go on.
     */
    @Modifying
    @Query("LOCK TABLE content_items IN SHARE ROW EXCLUSIVE MODE", nativeQuery = true)
    fun lockProjectOrder()

    @Query("SELECT COALESCE(MAX(c.position), 0) FROM ContentItem c")
    fun lastPosition(): Int

    /** The database clock now; `now()` would be the start of the transaction, before any wait for a row lock. */
    @Query("SELECT clock_timestamp()", nativeQuery = true)
    fun clockTimestamp(): Instant
}
