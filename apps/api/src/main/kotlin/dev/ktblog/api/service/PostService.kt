package dev.ktblog.api.service

import dev.ktblog.api.dto.PostPage
import dev.ktblog.api.dto.PostResponse
import dev.ktblog.api.dto.PostSummaryResponse
import dev.ktblog.api.entity.Post
import dev.ktblog.api.exception.PostNotFoundException
import dev.ktblog.api.repository.PostRepository
import io.micrometer.observation.ObservationRegistry
import org.springframework.data.domain.PageRequest
import org.springframework.data.domain.Sort
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

@Service
class PostService(
    private val postRepository: PostRepository,
    private val observationRegistry: ObservationRegistry,
) {
    @Transactional(readOnly = true)
    fun listPublished(
        page: Int,
        size: Int,
    ): PostPage =
        observationRegistry.observeOperation("posts.list") {
            val pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "publishedAt", "id"))
            val result = postRepository.findByVisibleTrue(pageable)
            PostPage(
                items = result.content.map { it.toSummaryResponse() },
                page = result.number,
                size = result.size,
                totalItems = result.totalElements,
                totalPages = result.totalPages,
            )
        }

    @Transactional(readOnly = true)
    fun getPublishedBySlug(slug: String): PostResponse =
        observationRegistry.observeOperation("posts.get") {
            postRepository
                .findBySlugAndVisibleTrue(slug)
                ?.toResponse()
                ?: throw PostNotFoundException(slug)
        }

    private fun Post.toSummaryResponse() = PostSummaryResponse(slug, title, summary, publishedAt)

    private fun Post.toResponse() = PostResponse(slug, title, summary, body, publishedAt, updatedAt)
}
