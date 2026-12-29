package dev.ktblog.api.controller

import dev.ktblog.api.entity.Post
import dev.ktblog.api.repository.PostRepository
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.http.MediaType
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.test.web.servlet.assertj.MockMvcTester
import java.time.Instant
import java.time.temporal.ChronoUnit

@SpringBootTest
@AutoConfigureMockMvc
class PostControllerTest(
    @Autowired private val mvc: MockMvcTester,
    @Autowired private val postRepository: PostRepository,
    @Autowired private val jdbc: JdbcClient,
) {
    @BeforeEach
    fun seed() {
        // Deleting an item removes its post too.
        jdbc.sql("DELETE FROM content_items").update()
        val now = Instant.now()
        postRepository.saveAll(
            listOf(
                post("older", now.minus(2, ChronoUnit.DAYS)),
                post("newer", now.minus(1, ChronoUnit.DAYS)),
                post("unpublished", now.minus(1, ChronoUnit.DAYS), visible = false),
                post("edited", now.minus(3, ChronoUnit.DAYS), updatedAt = EDITED_AT),
            ),
        )
    }

    @Test
    fun `GET api posts lists published posts newest first`() {
        val response = mvc.get().uri("/api/posts")

        assertThat(response).hasStatusOk()
        assertThat(response).bodyJson().extractingPath("$.items[*].slug").isEqualTo(listOf("newer", "older", "edited"))
        assertThat(response).bodyJson().extractingPath("$.totalItems").isEqualTo(3)
    }

    @Test
    fun `GET api posts paginates`() {
        val response = mvc.get().uri("/api/posts?page=1&size=1")

        assertThat(response).hasStatusOk()
        assertThat(response).bodyJson().extractingPath("$.items[*].slug").isEqualTo(listOf("older"))
        assertThat(response).bodyJson().extractingPath("$.totalPages").isEqualTo(3)
    }

    @Test
    fun `GET api posts returns an empty page past the last page`() {
        val response = mvc.get().uri("/api/posts?page=100000")

        assertThat(response).hasStatusOk()
        assertThat(response).bodyJson().extractingPath("$.items").isEqualTo(emptyList<Any>())
        assertThat(response).bodyJson().extractingPath("$.page").isEqualTo(100000)
    }

    @Test
    fun `GET api posts treats blank page and size as missing`() {
        val response = mvc.get().uri("/api/posts?page=&size=")

        assertThat(response).hasStatusOk()
        assertThat(response).bodyJson().extractingPath("$.page").isEqualTo(0)
        assertThat(response).bodyJson().extractingPath("$.size").isEqualTo(10)
    }

    @Test
    fun `GET api posts rejects a negative, too large or overflowing int as problem details`() {
        listOf("-1", "100001", "3000000000").forEach { page ->
            val response = mvc.get().uri("/api/posts?page=$page")

            assertThat(response).hasStatus(400).hasContentType(MediaType.APPLICATION_PROBLEM_JSON)
        }
    }

    @Test
    fun `GET api posts rejects an invalid page size as problem details`() {
        listOf("0", "51").forEach { size ->
            val response = mvc.get().uri("/api/posts?size=$size")

            assertThat(response).hasStatus(400).hasContentType(MediaType.APPLICATION_PROBLEM_JSON)
        }
    }

    @Test
    fun `GET api posts by slug returns the post with its body`() {
        val response = mvc.get().uri("/api/posts/newer")

        assertThat(response).hasStatusOk()
        assertThat(response).bodyJson().extractingPath("$.body").isEqualTo("Body of newer")
    }

    @Test
    fun `GET api posts by slug returns when the post was last updated, or null`() {
        assertThat(mvc.get().uri("/api/posts/edited"))
            .bodyJson()
            .extractingPath("$.updatedAt")
            .isEqualTo(EDITED_AT.toString())
        assertThat(mvc.get().uri("/api/posts/newer"))
            .bodyJson()
            .hasPath("$.updatedAt")
            .extractingPath("$.updatedAt")
            .isNull()
    }

    @Test
    fun `GET api posts by an unknown or unpublished slug returns 404 problem details`() {
        listOf("missing", "unpublished").forEach { slug ->
            val response = mvc.get().uri("/api/posts/$slug")

            assertThat(response).hasStatus(404).hasContentType(MediaType.APPLICATION_PROBLEM_JSON)
            assertThat(response).bodyJson().extractingPath("$.status").isEqualTo(404)
            assertThat(response).bodyJson().extractingPath("$.code").isEqualTo("post_not_found")
            assertThat(response)
                .bodyJson()
                .extractingPath("$")
                .asMap()
                .containsOnlyKeys("title", "status", "detail", "code")
        }
    }

    private fun post(
        slug: String,
        publishedAt: Instant,
        visible: Boolean = true,
        updatedAt: Instant? = null,
    ) = Post(
        itemId = newItemId(),
        title = "Title $slug",
        slug = slug,
        summary = "Summary of $slug",
        body = "Body of $slug",
        publishedAt = publishedAt,
        visible = visible,
        updatedAt = updatedAt,
    )

    private fun newItemId(): Long =
        jdbc
            .sql("INSERT INTO content_items (kind) VALUES ('post') RETURNING id")
            .query(Long::class.java)
            .single()

    private companion object {
        val EDITED_AT: Instant = Instant.parse("2026-02-03T04:05:06Z")
    }
}
