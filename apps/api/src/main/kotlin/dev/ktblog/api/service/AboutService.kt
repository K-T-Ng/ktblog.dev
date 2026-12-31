package dev.ktblog.api.service

import dev.ktblog.api.dto.AboutResponse
import dev.ktblog.api.repository.AboutPageRepository
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

@Service
class AboutService(
    private val aboutPageRepository: AboutPageRepository,
) {
    @ObservedRead("about.get")
    @Transactional(readOnly = true)
    fun get(): AboutResponse {
        val page = aboutPageRepository.findAll().single()
        return AboutResponse(page.body, page.stack.toDtos())
    }
}
