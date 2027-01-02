package dev.ktblog.api.controller

import dev.ktblog.api.testsupport.InMemoryTelemetry
import dev.ktblog.api.testsupport.assertProblem
import dev.ktblog.api.testsupport.attribute
import dev.ktblog.api.testsupport.read
import dev.ktblog.api.testsupport.send
import dev.ktblog.api.testsupport.signedIn
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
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
import org.springframework.test.web.servlet.assertj.MvcTestResult

@SpringBootTest
@AutoConfigureMockMvc
@Import(InMemoryTelemetry::class)
class CommentSettingsControllerTest(
    @Autowired private val mvc: MockMvcTester,
    @Autowired private val jdbc: JdbcClient,
) {
    // The switch is one value for the whole site, which the other test classes need off.
    @BeforeEach
    @AfterEach
    fun unpause() {
        jdbc.sql("UPDATE comment_settings SET paused = FALSE").update()
    }

    @BeforeEach
    fun seed() {
        jdbc.sql("DELETE FROM content_items").update()
        jdbc.sql("DELETE FROM bans").update()
        jdbc.sql("DELETE FROM users WHERE provider_user_id LIKE 'pause-%'").update()
        jdbc
            .sql(
                """
                WITH item AS (INSERT INTO content_items (kind) VALUES ('post') RETURNING id)
                INSERT INTO posts (item_id, title, slug, summary, body, published_at, visible)
                SELECT id, 'Title', 'visible', 'Summary', 'Body', now(), TRUE FROM item
                """,
            ).update()
    }

    @Test
    fun `commenting is not paused until the admin pauses it, and can be resumed`() {
        assertThat(settings().read<Boolean>("$.paused")).isFalse()

        assertThat(pause(true)).hasStatus(HttpStatus.NO_CONTENT)
        assertThat(settings().read<Boolean>("$.paused")).isTrue()

        assertThat(pause(false)).hasStatus(HttpStatus.NO_CONTENT)
        assertThat(settings().read<Boolean>("$.paused")).isFalse()
    }

    @Test
    fun `while paused, a user can neither comment, reply nor edit`() {
        val ada = newUser("Ada")
        val id: Int = comment(ada, "before").read("$.id")

        pause(true)

        assertProblem(comment(ada), HttpStatus.FORBIDDEN, "comments_paused")
        assertProblem(comment(ada, replyToId = id), HttpStatus.FORBIDDEN, "comments_paused")
        // Saving the text unchanged is refused like any other edit.
        listOf("after", "before").forEach {
            assertProblem(edit(ada, id, it), HttpStatus.FORBIDDEN, "comments_paused")
        }
        assertThat(bodies()).containsExactly("before")

        pause(false)
        assertThat(edit(ada, id, "after")).hasStatus(HttpStatus.NO_CONTENT)
        assertThat(comment(ada)).hasStatus(HttpStatus.CREATED)
    }

    @Test
    fun `while paused, likes and deleting still work`() {
        val ada = newUser("Ada")
        val id: Int = comment(ada).read("$.id")

        pause(true)

        assertThat(mvc.send(HttpMethod.PUT, "/api/posts/visible/like", user = ada)).hasStatus(HttpStatus.NO_CONTENT)
        assertThat(mvc.send(HttpMethod.DELETE, "/api/posts/visible/like", user = ada)).hasStatus(HttpStatus.NO_CONTENT)
        assertThat(mvc.send(HttpMethod.DELETE, "/api/comments/$id", user = ada)).hasStatus(HttpStatus.NO_CONTENT)
    }

    @Test
    fun `while paused, the admin still comments, replies and edits`() {
        val owner = newUser("Owner", admin = true)
        pause(true)

        val id: Int = comment(owner).read("$.id")

        assertThat(comment(owner, replyToId = id)).hasStatus(HttpStatus.CREATED)
        assertThat(edit(owner, id, "changed")).hasStatus(HttpStatus.NO_CONTENT)
        assertThat(commenting(owner)).isEqualTo("allowed")
    }

    @Test
    fun `engagement says paused to everybody but the admin, and banned to the banned`() {
        val ada = newUser("Ada")
        val banned = newUser("Bob")
        jdbc.sql("INSERT INTO bans (provider, provider_user_id) VALUES ('github', 'pause-Bob')").update()

        pause(true)

        assertThat(commenting(ada)).isEqualTo("paused")
        assertThat(commenting(null)).isEqualTo("paused")
        assertThat(commenting(banned)).isEqualTo("banned")
        assertProblem(comment(banned), HttpStatus.FORBIDDEN, "user_banned")
    }

    @Test
    fun `only the admin reads and flips the switch`() {
        val ada = newUser("Ada")

        listOf(
            mvc.send(HttpMethod.GET, "/api/admin/comment-settings", user = ada),
            mvc.send(HttpMethod.PUT, "/api/admin/comment-settings", """{"paused": true}""", user = ada),
        ).forEach { assertThat(it).hasStatus(HttpStatus.FORBIDDEN) }
        assertThat(mvc.send(HttpMethod.PUT, "/api/admin/comment-settings", "{}")).hasStatus(HttpStatus.BAD_REQUEST)
        assertThat(settings().read<Boolean>("$.paused")).isFalse()
    }

    @Test
    fun `reading and flipping the switch are observed`() {
        InMemoryTelemetry.spans.reset()

        pause(true)
        settings()

        val spans = InMemoryTelemetry.spans.finishedSpanItems
        assertThat(spans.single { it.name == "comment_settings.update" }.attribute("outcome")).isEqualTo("committed")
        assertThat(spans.map { it.name }).contains("comment_settings.get")
    }

    private fun comment(
        user: Authentication,
        body: String = "Hello",
        replyToId: Int? = null,
    ): MvcTestResult {
        val json = """{"body": "$body", "replyToId": $replyToId}"""
        return mvc.send(HttpMethod.POST, "/api/posts/visible/comments", json, user = user)
    }

    private fun edit(
        user: Authentication,
        id: Int,
        body: String,
    ) = mvc.send(HttpMethod.PUT, "/api/comments/$id", """{"body": "$body"}""", user = user)

    private fun bodies(): List<String> =
        mvc
            .get()
            .uri("/api/posts/visible/comments")
            .exchange()
            .read("$.threads[*].comment.body")

    private fun commenting(viewer: Authentication?): String {
        val request = mvc.get().uri("/api/posts/visible/engagement")
        viewer?.let { request.with(authentication(it)) }
        return request.exchange().read("$.commenting")
    }

    private fun newUser(
        name: String,
        admin: Boolean = false,
    ) = signedIn(
        admin = admin,
        userId =
            jdbc
                .sql(
                    """
                    INSERT INTO users (provider, provider_user_id, display_name) VALUES ('github', :id, :name)
                    RETURNING id
                    """,
                ).param("id", "pause-$name")
                .param("name", name)
                .query(Long::class.java)
                .single(),
    )

    private fun settings(): MvcTestResult = mvc.send(HttpMethod.GET, "/api/admin/comment-settings")

    private fun pause(paused: Boolean) =
        mvc.send(HttpMethod.PUT, "/api/admin/comment-settings", """{"paused": $paused}""")
}
