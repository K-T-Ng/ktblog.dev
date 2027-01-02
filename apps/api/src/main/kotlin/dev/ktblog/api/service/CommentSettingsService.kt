package dev.ktblog.api.service

import dev.ktblog.api.dto.CommentSettingsResponse
import dev.ktblog.api.repository.CommentSettingsRepository
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

/** The site-wide pause of commenting. */
@Service
class CommentSettingsService(
    private val commentSettingsRepository: CommentSettingsRepository,
) {
    @ObservedRead("comment_settings.get")
    @Transactional(readOnly = true)
    fun get(): CommentSettingsResponse = CommentSettingsResponse(commentSettingsRepository.isPaused())

    @ObservedWrite("comment_settings.update")
    @Transactional
    fun update(paused: Boolean) {
        commentSettingsRepository.setPaused(paused)
    }

    fun isPaused(): Boolean = commentSettingsRepository.isPaused()
}
