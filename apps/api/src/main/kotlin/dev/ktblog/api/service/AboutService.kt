package dev.ktblog.api.service

import dev.ktblog.api.dto.AboutResponse
import dev.ktblog.api.repository.AboutPageRepository
import io.micrometer.observation.ObservationRegistry
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

@Service
class AboutService(
    private val aboutPageRepository: AboutPageRepository,
    private val observationRegistry: ObservationRegistry,
) {
    @Transactional(readOnly = true)
    fun get(): AboutResponse =
        observationRegistry.observeOperation("about.get") {
            val page = aboutPageRepository.findAll().single()
            AboutResponse(page.body, page.stack.toDtos())
        }
}
