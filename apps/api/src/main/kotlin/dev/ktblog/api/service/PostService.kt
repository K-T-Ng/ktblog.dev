package dev.ktblog.api.service

import dev.ktblog.api.dto.PostPage
import dev.ktblog.api.dto.PostResponse
import dev.ktblog.api.dto.PostSummaryResponse
import dev.ktblog.api.entity.Post
import dev.ktblog.api.exception.PostNotFoundException
import dev.ktblog.api.repository.PostRepository
import io.micrometer.observation.Observation
import io.micrometer.observation.ObservationRegistry
import org.springframework.data.domain.PageRequest
import org.springframework.data.domain.Sort
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.time.Instant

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
        observe("posts.list") {
            val pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "publishedAt", "id"))
            val result = postRepository.findByPublishedAtLessThanEqual(Instant.now(), pageable)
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
        observe("posts.get") {
            postRepository
                .findBySlugAndPublishedAtLessThanEqual(slug, Instant.now())
                ?.toResponse()
                ?: throw PostNotFoundException(slug)
        }

    private fun <T> observe(
        name: String,
        operation: () -> T,
    ): T = Observation.createNotStarted(name, observationRegistry).observe<T>(operation)

    // Published posts always have publishedAt; the repository queries guarantee it.
    private fun Post.publishedInstant(): Instant = requireNotNull(publishedAt) { "Post $slug is not published" }

    private fun Post.toSummaryResponse() = PostSummaryResponse(slug, title, summary, publishedInstant())

    private fun Post.toResponse() = PostResponse(slug, title, summary, body, publishedInstant())
}
