package dev.ktblog.api.controller

import com.jayway.jsonpath.JsonPath
import dev.ktblog.api.domain.Provider
import dev.ktblog.api.domain.SignedInUser
import io.opentelemetry.api.common.AttributeKey
import io.opentelemetry.sdk.testing.exporter.InMemorySpanExporter
import io.opentelemetry.sdk.trace.SpanProcessor
import io.opentelemetry.sdk.trace.data.SpanData
import io.opentelemetry.sdk.trace.export.SimpleSpanProcessor
import jakarta.servlet.http.Cookie
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.context.TestConfiguration
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Import
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpMethod
import org.springframework.http.MediaType
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken
import org.springframework.security.core.authority.SimpleGrantedAuthority
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication
import org.springframework.test.web.servlet.assertj.MockMvcTester
import org.springframework.test.web.servlet.assertj.MvcTestResult
import java.util.UUID

@SpringBootTest
@AutoConfigureMockMvc
@Import(AdminPostControllerTest.Exporters::class)
class AdminPostControllerTest(
    @Autowired private val mvc: MockMvcTester,
    @Autowired private val jdbc: JdbcClient,
) {
    @TestConfiguration(proxyBeanMethods = false)
    class Exporters {
        // The exporter is no bean: Spring Boot would also batch spans into it, repeating them after a reset.
        @Bean
        fun inMemorySpanProcessor(): SpanProcessor = SimpleSpanProcessor.create(spanExporter)
    }

    @BeforeEach
    fun deleteContent() {
        jdbc.sql("DELETE FROM content_items").update()
    }

    @Test
    fun `a created post is an empty draft`() {
        val created = send(HttpMethod.POST, "/api/admin/posts")

        assertThat(created).hasStatus(201)
        val post = send(HttpMethod.GET, "/api/admin/posts/${created.id()}")
        assertThat(post).hasStatusOk()
        assertThat(post).bodyJson().isLenientlyEqualTo(
            """
            {"id": ${created.id()}, "title": "", "slug": "", "summary": "", "body": "", "revision": 0,
             "status": "draft", "slugFixed": false, "publishedAt": null, "updatedAt": null}
            """,
        )
    }

    @Test
    fun `reading an id that is no post is 404 item_not_found`() {
        val project =
            jdbc
                .sql("INSERT INTO content_items (kind) VALUES ('project') RETURNING id")
                .query(Long::class.java)
                .single()

        listOf(project, project + 1).forEach { id ->
            val response = send(HttpMethod.GET, "/api/admin/posts/$id")
            assertThat(response).hasStatus(404)
            assertThat(response).bodyJson().extractingPath("$.code").isEqualTo("item_not_found")
        }
    }

    @Test
    fun `saving writes every field and counts the revision up`() {
        val id = createPost()
        val token = lock(id)

        val saved =
            save(id, token, Draft(revision = 0, title = "Hello", slug = "hello", summary = "Short", text = "# Hi"))

        assertThat(saved).hasStatusOk()
        assertThat(saved).bodyJson().isLenientlyEqualTo("""{"revision": 1, "status": "draft"}""")
        assertThat(read(id)).bodyJson().isLenientlyEqualTo(
            """{"title": "Hello", "slug": "hello", "summary": "Short", "body": "# Hi", "revision": 1}""",
        )
    }

    @Test
    fun `saving without the lock is 409 edit_lock_lost and writes nothing`() {
        val id = createPost()
        val old = lock(id)
        lock(id, takeOver = true)

        assertConflict(save(id, old, Draft(revision = 0, title = "Late")), "edit_lock_lost")

        assertThat(read(id)).bodyJson().isLenientlyEqualTo("""{"title": "", "revision": 0}""")
    }

    @Test
    fun `saving renews the lock`() {
        val id = createPost()
        val token = lock(id)
        jdbc.sql("UPDATE content_items SET lock_expires_at = clock_timestamp() - INTERVAL '1 second'").update()

        assertThat(save(id, token, Draft(revision = 0))).hasStatusOk()

        assertConflict(
            send(HttpMethod.POST, "/api/admin/content/$id/lock", """{"takeOver": false}"""),
            "edit_lock_held",
        )
    }

    @Test
    fun `saving an old revision with other content is 409 revision_conflict and writes nothing`() {
        val id = createPost()
        val token = lock(id)
        save(id, token, Draft(revision = 0, title = "First"))

        assertConflict(save(id, token, Draft(revision = 0, title = "Other")), "revision_conflict")
        assertConflict(save(id, token, Draft(revision = 2, title = "First")), "revision_conflict")

        assertThat(read(id)).bodyJson().isLenientlyEqualTo("""{"title": "First", "revision": 1}""")
    }

    @Test
    fun `repeating a save whose response was lost succeeds without another revision`() {
        val id = createPost()
        val token = lock(id)
        save(id, token, Draft(revision = 0, title = "First"))

        val repeated = save(id, token, Draft(revision = 0, title = "First"))

        assertThat(repeated).hasStatusOk()
        assertThat(repeated).bodyJson().isLenientlyEqualTo("""{"revision": 1, "status": "draft"}""")
    }

    @Test
    fun `only the save right before can be repeated`() {
        val id = createPost()
        val token = lock(id)
        save(id, token, Draft(revision = 0, title = "Same"))
        save(id, token, Draft(revision = 1, title = "Same"))

        assertConflict(save(id, token, Draft(revision = 0, title = "Same")), "revision_conflict")
    }

    @Test
    fun `saving an id that is no post is 404 item_not_found`() {
        val project =
            jdbc
                .sql("INSERT INTO content_items (kind) VALUES ('project') RETURNING id")
                .query(Int::class.java)
                .single()

        val response = save(project, lock(project), Draft(revision = 0))

        assertThat(response).hasStatus(404)
        assertThat(response).bodyJson().extractingPath("$.code").isEqualTo("item_not_found")
    }

    @Test
    fun `a public post is published_with_changes until its working copy matches again`() {
        val id = createPost()
        val token = lock(id)
        save(id, token, Draft(revision = 0, title = "Hello", slug = "hello", summary = "Short", text = "# Hi"))
        publish(id)
        assertThat(read(id)).bodyJson().isLenientlyEqualTo(
            """
            {"status": "published", "slugFixed": true,
             "publishedAt": "2026-01-02T03:04:05Z", "updatedAt": null}
            """,
        )

        val changed =
            save(id, token, Draft(revision = 1, title = "Hello", slug = "hello", summary = "Short", text = "# Ho"))
        val undone =
            save(id, token, Draft(revision = 2, title = "Hello", slug = "hello", summary = "Short", text = "# Hi"))

        assertThat(changed).bodyJson().extractingPath("$.status").isEqualTo("published_with_changes")
        assertThat(undone).bodyJson().extractingPath("$.status").isEqualTo("published")
    }

    @Test
    fun `an unpublished post is a draft whose slug stays fixed`() {
        val id = createPost()
        publish(id)
        jdbc.sql("UPDATE posts SET visible = FALSE").update()

        assertThat(read(id)).bodyJson().isLenientlyEqualTo("""{"status": "draft", "slugFixed": true}""")
    }

    @Test
    fun `fields at their length limit are saved and longer ones are 400`() {
        val id = createPost()
        val token = lock(id)
        val title = "t".repeat(200)
        val slug = "s".repeat(200)
        val summary = "m".repeat(500)
        val text = "b".repeat(200_000)

        assertThat(save(id, token, Draft(0, title, slug, summary, text))).hasStatusOk()
        listOf(
            save(id, token, Draft(1, title = title + "t")),
            save(id, token, Draft(1, slug = slug + "s")),
            save(id, token, Draft(1, summary = summary + "m")),
            save(id, token, Draft(1, text = text + "b")),
        ).forEach { assertThat(it).hasStatus(400).hasContentType(MediaType.APPLICATION_PROBLEM_JSON) }
    }

    @Test
    fun `a NUL character in any text field is 400`() {
        val id = createPost()
        val token = lock(id)
        // The JSON escape, which the parser turns into the character.
        val nul = "a\\u0000b"

        listOf(
            Draft(revision = 0, title = nul),
            Draft(revision = 0, slug = nul),
            Draft(revision = 0, summary = nul),
            Draft(revision = 0, text = nul),
        ).forEach { assertThat(save(id, token, it)).hasStatus(400).hasContentType(MediaType.APPLICATION_PROBLEM_JSON) }
    }

    @Test
    fun `listing and reading posts are observed`() {
        val id = createPost()
        spanExporter.reset()

        send(HttpMethod.GET, "/api/admin/posts")
        read(id)

        assertThat(spanExporter.finishedSpanItems.map { it.name })
            .containsOnlyOnce("posts.admin.list", "posts.admin.get")
    }

    @Test
    fun `a save without all fields or the lock header is 400`() {
        val id = createPost()
        val uri = "/api/admin/posts/$id/draft"
        val complete = Draft(revision = 0).json()

        assertThat(send(HttpMethod.PUT, uri, complete)).hasStatus(400)
        assertThat(send(HttpMethod.PUT, uri, """{"revision": 0}""", lock(id))).hasStatus(400)
        assertThat(send(HttpMethod.PUT, uri, complete.replace("\"revision\": 0,", ""), lock(id, true)))
            .hasStatus(400)
    }

    @Test
    fun `the list shows the three statuses, the last changed post first`() {
        val public = createPost()
        val changed = createPost()
        publish(public)
        publish(changed)
        save(changed, lock(changed), Draft(revision = 0, title = "Changed"))
        val draft = createPost()

        val list = send(HttpMethod.GET, "/api/admin/posts")

        assertThat(list).hasStatusOk()
        assertThat(list).bodyJson().isLenientlyEqualTo(
            """
            {"page": 0, "size": 10, "totalItems": 3, "totalPages": 1, "items": [
              {"id": $draft, "title": "", "status": "draft", "publishedAt": null, "updatedAt": null},
              {"id": $changed, "title": "Changed", "status": "published_with_changes"},
              {"id": $public, "title": "", "status": "published", "publishedAt": "2026-01-02T03:04:05Z"}
            ]}
            """,
        )
    }

    @Test
    fun `the list is paginated`() {
        val oldest = createPost()
        repeat(2) { createPost() }

        val second = send(HttpMethod.GET, "/api/admin/posts?page=1&size=2")

        assertThat(second).bodyJson().isLenientlyEqualTo(
            """{"page": 1, "size": 2, "totalItems": 3, "totalPages": 2, "items": [{"id": $oldest}]}""",
        )
        assertThat(send(HttpMethod.GET, "/api/admin/posts?size=51")).hasStatus(400)
    }

    @Test
    fun `the list needs no more queries for more posts`() {
        repeat(2) { publish(createPost()) }
        val forTwo = queriesToList()
        repeat(5) { publish(createPost()) }

        assertThat(queriesToList()).isEqualTo(forTwo).isPositive()
    }

    @Test
    fun `a reader gets 403 and a signed out visitor 401`() {
        val id = createPost()
        val draft = Draft(revision = 0).json()
        val requests =
            listOf(
                Triple(HttpMethod.GET, "/api/admin/posts", null),
                Triple(HttpMethod.POST, "/api/admin/posts", null),
                Triple(HttpMethod.GET, "/api/admin/posts/$id", null),
                Triple(HttpMethod.PUT, "/api/admin/posts/$id/draft", draft),
            )

        requests.forEach { (method, uri, body) ->
            assertThat(send(method, uri, body, UUID.randomUUID().toString(), signedIn(admin = false))).hasStatus(403)
            assertThat(send(method, uri, body, UUID.randomUUID().toString(), user = null)).hasStatus(401)
        }
    }

    @Test
    fun `creating and saving are observed without any content`() {
        spanExporter.reset()

        val id = createPost()
        val token = lock(id)
        save(id, token, Draft(revision = 0, title = "secret-title", text = "secret-body"))
        save(id, token, Draft(revision = 0, title = "secret-other"))

        val created = spanExporter.finishedSpanItems.single { it.name == "content.create" }
        assertThat(created.attribute("outcome")).isEqualTo("committed")
        assertThat(created.attribute("content.kind")).isEqualTo("post")
        assertThat(created.attribute("content.item_id")).isEqualTo(id.toString())
        assertThat(created.attribute("user.id")).isEqualTo("99")
        val saves = spanExporter.finishedSpanItems.filter { it.name == "content.save" }
        assertThat(saves.map { it.attribute("outcome") }).containsExactly("committed", "conflict")
        assertThat(saves.first().attribute("content.kind")).isEqualTo("post")
        assertThat(saves.first().attribute("content.item_id")).isEqualTo(id.toString())
        assertThat(saves.first().attribute("content.revision")).isEqualTo("1")
        assertThat(spanExporter.finishedSpanItems.toString()).doesNotContain("secret-", token)
    }

    private fun queriesToList(): Int {
        spanExporter.reset()
        assertThat(send(HttpMethod.GET, "/api/admin/posts?size=50")).hasStatusOk()
        return spanExporter.finishedSpanItems.count { it.name == "query" }
    }

    private fun SpanData.attribute(key: String) = attributes.get(AttributeKey.stringKey(key))

    private fun createPost(): Int = send(HttpMethod.POST, "/api/admin/posts").id()

    private fun read(id: Int) = send(HttpMethod.GET, "/api/admin/posts/$id")

    private fun lock(
        id: Int,
        takeOver: Boolean = false,
    ): String {
        val response = send(HttpMethod.POST, "/api/admin/content/$id/lock", """{"takeOver": $takeOver}""")
        return JsonPath.read(response.response.contentAsString, "$.token")
    }

    private fun save(
        id: Int,
        token: String,
        draft: Draft,
    ) = send(HttpMethod.PUT, "/api/admin/posts/$id/draft", draft.json(), token)

    private data class Draft(
        val revision: Int,
        val title: String = "",
        val slug: String = "",
        val summary: String = "",
        val text: String = "",
    ) {
        fun json() =
            """{"revision": $revision, "title": "$title", "slug": "$slug", "summary": "$summary", "body": "$text"}"""
    }

    /** Publishing is not built yet, so this copies the working copy the way it will. */
    private fun publish(id: Int) {
        // Publishing needs a slug of its own.
        jdbc.sql("UPDATE post_drafts SET slug = 'post-' || item_id WHERE item_id = ? AND slug = ''").param(id).update()
        jdbc
            .sql(
                """
                INSERT INTO posts (item_id, title, slug, summary, body, visible, published_at)
                SELECT item_id, title, slug, summary, body, TRUE, '2026-01-02T03:04:05Z'
                FROM post_drafts WHERE item_id = ?
                """,
            ).param(id)
            .update()
    }

    private fun assertConflict(
        response: MvcTestResult,
        code: String,
    ) {
        assertThat(response).hasStatus(409).hasContentType(MediaType.APPLICATION_PROBLEM_JSON)
        assertThat(response).bodyJson().extractingPath("$.code").isEqualTo(code)
    }

    private fun MvcTestResult.id(): Int = JsonPath.read(response.contentAsString, "$.id")

    /** The real browser flow: token from `GET /api/auth/csrf`, sent back as cookie and `X-XSRF-TOKEN` header. */
    private fun send(
        method: HttpMethod,
        uri: String,
        body: String? = null,
        lockToken: String? = null,
        user: UsernamePasswordAuthenticationToken? = ADMIN,
    ): MvcTestResult {
        val csrf =
            mvc
                .get()
                .uri("/api/auth/csrf")
                .exchange()
                .response
        val cookie = csrf.getHeaders(HttpHeaders.SET_COOKIE).single { it.startsWith("XSRF-TOKEN=") }
        val request =
            mvc
                .method(method)
                .uri(uri)
                .cookie(Cookie("XSRF-TOKEN", cookie.substringAfter("=").substringBefore(";")))
                .header("X-XSRF-TOKEN", JsonPath.read<String>(csrf.contentAsString, "$.token"))
        user?.let { request.with(authentication(it)) }
        lockToken?.let { request.header("X-Edit-Lock", it) }
        body?.let { request.contentType(MediaType.APPLICATION_JSON).content(it) }
        return request.exchange()
    }

    private companion object {
        val spanExporter: InMemorySpanExporter = InMemorySpanExporter.create()
        val ADMIN = signedIn(admin = true)

        fun signedIn(admin: Boolean) =
            UsernamePasswordAuthenticationToken(
                SignedInUser(userId = 99, provider = Provider.GITHUB, admin = admin),
                null,
                listOf(SimpleGrantedAuthority(if (admin) "ROLE_ADMIN" else "ROLE_USER")),
            )
    }
}
