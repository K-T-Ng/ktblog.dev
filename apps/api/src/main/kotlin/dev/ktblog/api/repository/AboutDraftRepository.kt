package dev.ktblog.api.repository

import dev.ktblog.api.entity.AboutDraft
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Query

interface AboutDraftRepository : JpaRepository<AboutDraft, Long> {
    /**
     * The id of the one About item. Only the id: an entity loaded before the item's row is locked would keep its
     * old state afterwards.
     */
    @Query("SELECT d.itemId FROM AboutDraft d")
    fun findItemId(): Long
}
