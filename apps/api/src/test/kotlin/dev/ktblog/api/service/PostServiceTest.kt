package dev.ktblog.api.service

import dev.ktblog.api.entity.Post
import dev.ktblog.api.exception.PostNotFoundException
import dev.ktblog.api.repository.PostRepository
import io.micrometer.observation.tck.TestObservationRegistry
import io.micrometer.observation.tck.TestObservationRegistryAssert.assertThat
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.assertThrows
import org.mockito.ArgumentMatchers.any
import org.mockito.ArgumentMatchers.eq
import org.mockito.Mockito.mock
import org.mockito.Mockito.`when`
import org.springframework.data.domain.PageImpl
import org.springframework.data.domain.Pageable
import java.time.Instant
import kotlin.test.assertEquals

class PostServiceTest {
    private val postRepository = mock(PostRepository::class.java)
    private val observationRegistry = TestObservationRegistry.create()
    private val postService = PostService(postRepository, observationRegistry)

    private val post = Post("Title", "a-slug", "Summary", "Body", Instant.parse("2026-01-01T00:00:00Z"))

    // Mockito matchers return null, which Kotlin rejects for non-null parameters.
    private fun anyInstant(): Instant {
        any(Instant::class.java)
        return Instant.EPOCH
    }

    private fun anyPageable(): Pageable {
        any(Pageable::class.java)
        return Pageable.unpaged()
    }

    @Test
    fun `listPublished maps entities to a page of summaries inside a posts list observation`() {
        `when`(postRepository.findByPublishedAtLessThanEqual(anyInstant(), anyPageable()))
            .thenAnswer { PageImpl(listOf(post), it.getArgument<Pageable>(1), 1) }

        val page = postService.listPublished(0, 10)

        assertEquals(listOf("a-slug"), page.items.map { it.slug })
        assertEquals(1, page.totalItems)
        assertThat(observationRegistry).hasSingleObservationThat().hasNameEqualTo("posts.list").hasBeenStopped()
    }

    @Test
    fun `getPublishedBySlug maps the entity inside a posts get observation`() {
        `when`(postRepository.findBySlugAndPublishedAtLessThanEqual(eq("a-slug") ?: "", anyInstant()))
            .thenReturn(post)

        assertEquals("Body", postService.getPublishedBySlug("a-slug").body)
        assertThat(observationRegistry).hasSingleObservationThat().hasNameEqualTo("posts.get").hasBeenStopped()
    }

    @Test
    fun `getPublishedBySlug throws and records the error when the post is missing`() {
        assertThrows<PostNotFoundException> { postService.getPublishedBySlug("missing") }

        assertThat(observationRegistry)
            .hasSingleObservationThat()
            .hasNameEqualTo("posts.get")
            .assertThatError()
            .isInstanceOf(PostNotFoundException::class.java)
    }
}
