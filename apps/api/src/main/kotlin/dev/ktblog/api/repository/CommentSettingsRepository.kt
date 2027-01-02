package dev.ktblog.api.repository

import dev.ktblog.api.entity.CommentSettings
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Modifying
import org.springframework.data.jpa.repository.Query
import org.springframework.data.repository.query.Param

interface CommentSettingsRepository : JpaRepository<CommentSettings, Boolean> {
    @Query("SELECT s.paused FROM CommentSettings s")
    fun isPaused(): Boolean

    @Modifying
    @Query("UPDATE CommentSettings s SET s.paused = :paused")
    fun setPaused(
        @Param("paused") paused: Boolean,
    )
}
