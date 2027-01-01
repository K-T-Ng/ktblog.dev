package dev.ktblog.api.controller

import dev.ktblog.api.domain.SignedInUser
import dev.ktblog.api.testsupport.InMemoryTelemetry
import dev.ktblog.api.testsupport.assertProblem
import dev.ktblog.api.testsupport.attribute
import dev.ktblog.api.testsupport.send
import dev.ktblog.api.testsupport.signedIn
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.context.annotation.Import
import org.springframework.http.HttpMethod
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.security.core.Authentication
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication
import org.springframework.test.web.servlet.assertj.MockMvcTester

@SpringBootTest
@AutoConfigureMockMvc
@Import(InMemoryTelemetry::class)
class EngagementControllerTest(
    @Autowired private val mvc: MockMvcTester,
    @Autowired private val jdbc: JdbcClient,
) {
    @BeforeEach
    fun seed() {
        // Deleting an item removes its post too.
        jdbc.sql("DELETE FROM content_items").update()
        insertPost("visible")
    }

    @Test
    fun `a signed-out caller reads the engagement of a post`() {
        val response = mvc.get().uri("/api/posts/visible/engagement")

        assertThat(response).hasStatusOk()
        assertThat(response).bodyJson().isStrictlyEqualTo(
            """{"likeCount": 0, "commentCount": 0, "liked": false, "commenting": "sign_in_required"}""",
        )
    }

    @Test
    fun `a user likes a post, which everybody then sees counted`() {
        val reader = newUser("reader")

        assertThat(like(reader)).hasStatus(HttpStatus.NO_CONTENT)

        assertEngagement(viewer = reader, likeCount = 1, liked = true)
        assertEngagement(viewer = newUser("other"), likeCount = 1, liked = false)
        assertEngagement(viewer = null, likeCount = 1, liked = false)
    }

    @Test
    fun `liking twice changes nothing`() {
        val reader = newUser("reader")
        like(reader)

        assertThat(like(reader)).hasStatus(HttpStatus.NO_CONTENT)

        assertEngagement(viewer = reader, likeCount = 1, liked = true)
    }

    @Test
    fun `removing a like takes back only the own one, and removing it twice changes nothing`() {
        val reader = newUser("reader")
        val other = newUser("other")
        like(reader)
        like(other)

        assertThat(unlike(reader)).hasStatus(HttpStatus.NO_CONTENT)
        assertThat(unlike(reader)).hasStatus(HttpStatus.NO_CONTENT)

        assertEngagement(viewer = reader, likeCount = 1, liked = false)
        assertEngagement(viewer = other, likeCount = 1, liked = true)
    }

    @Test
    fun `the engagement counts the comments and replies that are not deleted`() {
        val reader = newUser("reader")
        val thread = insertComment(reader)
        insertComment(reader, replyTo = thread)
        insertComment(reader, deleted = true)

        assertThat(mvc.get().uri("/api/posts/visible/engagement"))
            .bodyJson()
            .extractingPath("$.commentCount")
            .isEqualTo(2)
    }

    @Test
    fun `a user may comment, and a session without a user counts as signed out`() {
        val reader = newUser("reader")
        val gone = newUser("gone")
        jdbc.sql("DELETE FROM users WHERE id = :id").param("id", (gone.principal as SignedInUser).userId).update()

        assertCommenting(reader, "allowed")
        assertCommenting(gone, "sign_in_required")
    }

    @Test
    fun `a signed-out caller gets 401 when liking or removing a like`() {
        assertThat(like(null)).hasStatus(HttpStatus.UNAUTHORIZED)
        assertThat(unlike(null)).hasStatus(HttpStatus.UNAUTHORIZED)

        assertEngagement(viewer = null, likeCount = 0, liked = false)
    }

    @Test
    fun `a session whose user no longer exists counts as signed out`() {
        val gone = newUser("gone")
        jdbc.sql("DELETE FROM users WHERE id = :id").param("id", (gone.principal as SignedInUser).userId).update()

        assertProblem(like(gone), HttpStatus.UNAUTHORIZED, "user_not_found")
        assertProblem(unlike(gone), HttpStatus.UNAUTHORIZED, "user_not_found")
        assertEngagement(viewer = gone, likeCount = 0, liked = false)
    }

    @Test
    fun `a hidden or unknown post answers 404`() {
        val reader = newUser("reader")
        insertPost("hidden", visible = false)

        listOf("hidden", "missing").forEach { slug ->
            val responses =
                listOf(
                    mvc.get().uri("/api/posts/$slug/engagement").exchange(),
                    like(reader, slug),
                    unlike(reader, slug),
                )

            responses.forEach { assertProblem(it, HttpStatus.NOT_FOUND, "post_not_found") }
        }
    }

    @Test
    fun `unpublishing hides the likes of a post and publishing brings them back`() {
        val reader = newUser("reader")
        like(reader)

        jdbc.sql("UPDATE posts SET visible = FALSE WHERE slug = 'visible'").update()
        assertThat(mvc.get().uri("/api/posts/visible/engagement")).hasStatus(HttpStatus.NOT_FOUND)
        jdbc.sql("UPDATE posts SET visible = TRUE WHERE slug = 'visible'").update()

        assertEngagement(viewer = reader, likeCount = 1, liked = true)
    }

    @Test
    fun `deleting a post deletes its likes`() {
        like(newUser("reader"))

        jdbc.sql("DELETE FROM content_items WHERE kind = 'post'").update()

        assertThat(jdbc.sql("SELECT count(*) FROM post_likes").query(Long::class.java).single()).isZero()
    }

    @Test
    fun `reading and writing likes are observed, with the user on the write spans`() {
        val reader = newUser("reader")
        val userId = (reader.principal as SignedInUser).userId.toString()
        InMemoryTelemetry.spans.reset()

        like(reader)
        unlike(reader)
        mvc.get().uri("/api/posts/visible/engagement").exchange()

        listOf("like.create", "like.delete").forEach { name ->
            val span = spanNamed(name)
            assertThat(span.attribute("outcome")).isEqualTo("committed")
            assertThat(span.attribute("user.id")).isEqualTo(userId)
        }
        spanNamed("engagement.get")
    }

    private fun spanNamed(name: String) = InMemoryTelemetry.spans.finishedSpanItems.single { it.name == name }

    private fun like(
        user: Authentication?,
        slug: String = "visible",
    ) = mvc.send(HttpMethod.PUT, "/api/posts/$slug/like", user = user)

    private fun unlike(
        user: Authentication?,
        slug: String = "visible",
    ) = mvc.send(HttpMethod.DELETE, "/api/posts/$slug/like", user = user)

    private fun assertEngagement(
        viewer: Authentication?,
        likeCount: Int,
        liked: Boolean,
    ) {
        val request = mvc.get().uri("/api/posts/visible/engagement")
        viewer?.let { request.with(authentication(it)) }

        val response = request.exchange()

        assertThat(response).hasStatusOk()
        assertThat(response).bodyJson().extractingPath("$.likeCount").isEqualTo(likeCount)
        assertThat(response).bodyJson().extractingPath("$.liked").isEqualTo(liked)
    }

    private fun assertCommenting(
        viewer: Authentication,
        commenting: String,
    ) {
        assertThat(mvc.get().uri("/api/posts/visible/engagement").with(authentication(viewer)))
            .bodyJson()
            .extractingPath("$.commenting")
            .isEqualTo(commenting)
    }

    private fun insertComment(
        user: Authentication,
        replyTo: Long? = null,
        deleted: Boolean = false,
    ): Long =
        jdbc
            .sql(
                """
                INSERT INTO comments (item_id, user_id, thread_id, reply_to_id, body, deleted_at)
                SELECT item_id, :user, CAST(:replyTo AS bigint), CAST(:replyTo AS bigint),
                    CASE WHEN :deleted THEN NULL ELSE 'Hello' END, CASE WHEN :deleted THEN now() END
                FROM posts WHERE slug = 'visible'
                RETURNING id
                """,
            ).param("user", (user.principal as SignedInUser).userId)
            .param("replyTo", replyTo)
            .param("deleted", deleted)
            .query(Long::class.java)
            .single()

    private fun newUser(name: String) =
        signedIn(
            admin = false,
            userId =
                jdbc
                    .sql(
                        """
                        INSERT INTO users (provider, provider_user_id, display_name) VALUES ('github', :id, :id)
                        ON CONFLICT (provider, provider_user_id) DO UPDATE SET display_name = EXCLUDED.display_name
                        RETURNING id
                        """,
                    ).param("id", "engagement-$name")
                    .query(Long::class.java)
                    .single(),
        )

    private fun insertPost(
        slug: String,
        visible: Boolean = true,
    ) {
        jdbc
            .sql(
                """
                WITH item AS (INSERT INTO content_items (kind) VALUES ('post') RETURNING id)
                INSERT INTO posts (item_id, title, slug, summary, body, published_at, visible)
                SELECT id, 'Title', :slug, 'Summary', 'Body', now(), :visible FROM item
                """,
            ).param("slug", slug)
            .param("visible", visible)
            .update()
    }
}
