package dev.ktblog.api.controller

import com.jayway.jsonpath.JsonPath
import io.opentelemetry.api.common.AttributeKey
import io.opentelemetry.sdk.trace.data.SpanData
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.context.annotation.Import
import org.springframework.http.HttpMethod
import org.springframework.http.MediaType
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.test.web.servlet.assertj.MockMvcTester
import org.springframework.test.web.servlet.assertj.MvcTestResult
import org.springframework.transaction.PlatformTransactionManager
import org.springframework.transaction.support.TransactionTemplate
import java.util.UUID
import java.util.concurrent.Callable
import java.util.concurrent.CompletableFuture
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

@SpringBootTest
@AutoConfigureMockMvc
@Import(InMemorySpans::class)
class AdminProjectControllerTest(
    @Autowired private val mvc: MockMvcTester,
    @Autowired private val jdbc: JdbcClient,
    @Autowired private val transactionManager: PlatformTransactionManager,
) {
    @BeforeEach
    fun deleteContent() {
        jdbc.sql("DELETE FROM content_items").update()
    }

    @Test
    fun `a new project is an empty draft`() {
        val created = mvc.send(HttpMethod.POST, "/api/admin/projects")

        assertThat(created).hasStatus(201)
        assertThat(mvc.send(HttpMethod.GET, "/api/admin/projects/${created.read<Int>("$.id")}"))
            .bodyJson()
            .isLenientlyEqualTo(
                """
                {"name": "", "summary": "", "description": "", "techTags": [], "links": [], "revision": 0,
                 "status": "draft"}
                """,
            )
    }

    @Test
    fun `saving writes every field as a new revision`() {
        val project = newProject()

        val saved = project.save(Draft())

        assertThat(saved).hasStatusOk()
        assertThat(saved).bodyJson().isLenientlyEqualTo("""{"revision": 1, "status": "draft"}""")
        assertThat(project.read()).bodyJson().isLenientlyEqualTo(
            """
            {"name": "Tool", "summary": "Short", "description": "Long", "techTags": ["Kotlin"],
             "links": ["https://example.com/tool"], "revision": 1}
            """,
        )
    }

    @Test
    fun `the same save again succeeds, and an old revision is a conflict`() {
        val project = newProject()
        project.save(Draft())

        assertThat(project.save(Draft(), revision = 0)).bodyJson().isLenientlyEqualTo("""{"revision": 1}""")

        assertProblem(project.save(Draft(links = emptyList()), revision = 0), 409, "revision_conflict")
        assertProblem(project.save(Draft(), token = UUID.randomUUID().toString()), 409, "edit_lock_lost")
    }

    @Test
    fun `a draft cannot be saved over another kind of item`() {
        val post = mvc.send(HttpMethod.POST, "/api/admin/posts").read<Int>("$.id")
        val project = Project(post, lock(post))

        assertProblem(project.save(Draft()), 404, "item_not_found")
        assertProblem(project.read(), 404, "item_not_found")
    }

    @Test
    fun `fields over their limits are rejected, and nothing is written`() {
        val project = newProject()

        listOf(
            Draft(name = "a".repeat(201)),
            Draft(summary = "a".repeat(501)),
            Draft(description = "a".repeat(2_001)),
            Draft(techTags = List(21) { "tag" }),
            Draft(techTags = listOf("a".repeat(51))),
            Draft(links = List(11) { "https://example.com" }),
            Draft(links = listOf("a".repeat(2_049))),
            Draft(name = "\\u0000"),
            Draft(techTags = listOf("\\u0000")),
        ).forEach { assertThat(project.save(it)).hasStatus(400) }
        listOf("""[null]""", "null").forEach { links ->
            val body =
                """{"revision": 0, "name": "", "summary": "", "description": "", "techTags": [], "links": $links}"""
            assertThat(mvc.send(HttpMethod.PUT, "/api/admin/projects/${project.id}/draft", body, project.token))
                .hasStatus(400)
        }
        assertThat(project.read()).bodyJson().extractingPath("$.revision").isEqualTo(0)
        val full =
            Draft(
                name = "a".repeat(200),
                summary = "a".repeat(500),
                description = "a".repeat(2_000),
                techTags = List(20) { "a".repeat(50) },
                links = List(10) { "a".repeat(2_048) },
            )
        assertThat(project.save(full)).hasStatusOk()
    }

    @Test
    fun `new projects go last in the list, drafts included`() {
        val first = newProject()
        val second = newProject()
        first.save(Draft(name = "One"))

        val list = mvc.send(HttpMethod.GET, "/api/admin/projects?size=1&page=1")

        assertThat(list).bodyJson().isLenientlyEqualTo("""{"page": 1, "size": 1, "totalItems": 2, "totalPages": 2}""")
        assertThat(list.read<Int>("$.items[0].id")).isEqualTo(second.id)
        assertThat(mvc.send(HttpMethod.GET, "/api/admin/projects")).bodyJson().isLenientlyEqualTo(
            """{"items": [{"name": "One", "status": "draft"}, {"name": "", "status": "draft"}]}""",
        )
        assertThat(first.id).isLessThan(second.id)
    }

    @Test
    fun `projects created at once take different places`() {
        val executor = Executors.newFixedThreadPool(2)

        // Holds back the inserts until both creations are under way.
        val submitted =
            TransactionTemplate(transactionManager).execute {
                jdbc.sql("LOCK TABLE content_items IN SHARE MODE").update()
                val pending = List(2) { executor.submit(Callable { mvc.send(HttpMethod.POST, "/api/admin/projects") }) }
                awaitBlocked(2)
                pending
            }
        checkNotNull(submitted).forEach { assertThat(it.get(10, TimeUnit.SECONDS)).hasStatus(201) }
        executor.shutdown()

        val positions = jdbc.sql("SELECT position FROM content_items ORDER BY position").query(Int::class.java).list()
        assertThat(positions).containsExactly(1, 2)
    }

    @Test
    fun `moving a project swaps it with its neighbour, without an edit lock`() {
        val (first, second, third) = List(3) { newProjectId() }

        assertThat(move(third, "up")).hasStatus(204)
        assertThat(order()).containsExactly(first, third, second)

        assertThat(move(first, "down")).hasStatus(204)
        assertThat(order()).containsExactly(third, first, second)
    }

    @Test
    fun `moving past either end changes nothing`() {
        val (first, second) = List(2) { newProjectId() }

        assertThat(move(first, "up")).hasStatus(204)
        assertThat(move(second, "down")).hasStatus(204)

        assertThat(order()).containsExactly(first, second)
    }

    @Test
    fun `only an existing project can be moved, up or down`() {
        val post = mvc.send(HttpMethod.POST, "/api/admin/posts").read<Int>("$.id")
        val project = newProjectId()

        assertProblem(move(post, "up"), 404, "item_not_found")
        assertProblem(move(Int.MAX_VALUE, "up"), 404, "item_not_found")
        assertThat(move(project, "left")).hasStatus(400)
    }

    @Test
    fun `a move changes what readers see at once, and leaves lock, revision and drafts alone`() {
        val first = newProject()
        first.save(Draft(name = "One"))
        first.publish()
        val hidden = newProject()
        val last = newProject()
        last.save(Draft(name = "Three"))
        last.publish()

        // Over the draft in between, which keeps its place in the order.
        move(last.id, "up")
        move(last.id, "up")

        assertThat(order()).containsExactly(last.id, first.id, hidden.id)
        assertThat(publicList()).bodyJson().isLenientlyEqualTo("""{"items": [{"name": "Three"}, {"name": "One"}]}""")
        assertThat(last.read()).bodyJson().isLenientlyEqualTo("""{"revision": 1, "status": "published"}""")
        assertThat(last.save(Draft(name = "Still held"))).hasStatusOk()
    }

    @Test
    fun `projects moved at once never share a place`() {
        val (first, second, third) = List(3) { newProjectId() }
        val executor = Executors.newFixedThreadPool(2)

        // Holds back the updates until both moves are under way.
        val submitted =
            TransactionTemplate(transactionManager).execute {
                jdbc.sql("LOCK TABLE content_items IN SHARE MODE").update()
                val pending = listOf(second, third).map { executor.submit(Callable { move(it, "up") }) }
                awaitBlocked(2)
                pending
            }
        checkNotNull(submitted).forEach { assertThat(it.get(10, TimeUnit.SECONDS)).hasStatus(204) }
        executor.shutdown()

        val positions = jdbc.sql("SELECT position FROM content_items ORDER BY position").query(Int::class.java).list()
        assertThat(positions).containsExactly(1, 2, 3)
        assertThat(order()).containsExactlyInAnyOrder(first, second, third)
    }

    @Test
    fun `publishing makes the project public, and the status follows later changes`() {
        val project = newProject()
        project.save(Draft())

        val published = project.publish()

        assertThat(published).hasStatusOk()
        assertThat(published).bodyJson().isLenientlyEqualTo(
            """{"status": "published", "publishedAt": null, "updatedAt": null}""",
        )
        assertThat(publicList()).bodyJson().isLenientlyEqualTo(
            """
            {"items": [{"name": "Tool", "summary": "Short", "description": "Long", "techTags": ["Kotlin"],
                        "links": ["https://example.com/tool"]}]}
            """,
        )
        // Each field on its own counts as a change, and undoing it returns to published.
        listOf(
            Draft(name = "Other"),
            Draft(summary = "Other"),
            Draft(description = "Other"),
            Draft(techTags = listOf("Java")),
            Draft(links = emptyList()),
        ).forEach {
            assertThat(project.save(it)).bodyJson().extractingPath("$.status").isEqualTo("published_with_changes")
            assertThat(project.save(Draft())).bodyJson().extractingPath("$.status").isEqualTo("published")
        }
        project.save(Draft(name = "Changed"))
        assertThat(publicList()).bodyJson().extractingPath("$.items[0].name").isEqualTo("Tool")
        project.publish()
        assertThat(publicList()).bodyJson().extractingPath("$.items[0].name").isEqualTo("Changed")
    }

    @Test
    fun `publishing a blank working copy names every field`() {
        val project = newProject()
        project.save(Draft(name = " ", summary = "", description = "", techTags = emptyList(), links = emptyList()))

        val response = project.publish()

        assertProblem(response, 422, "publish_invalid")
        assertThat(response)
            .bodyJson()
            .extractingPath("$.errors[*].field")
            .asArray()
            .containsExactly("name", "summary", "description")
    }

    @Test
    fun `only absolute http and https links can be published`() {
        val project = newProject()
        val bad =
            listOf(
                "javascript:alert(1)",
                "ftp://example.com",
                "mailto:someone@example.com",
                "/relative",
                "example.com",
                "https:example.com",
                "https://",
                "https://:80",
                "https://exa mple.com",
                " https://example.com",
                "",
                "https://@",
                "https://user@",
                "https://user@:80",
                "https://%20",
                "https://example.com:abc",
                "https://example.com:99999",
                "https://example.com:65536",
                "https://999.999.999.999",
                "https://[fe80::1%25eth0]",
            )

        bad.forEach { link ->
            project.save(Draft(links = listOf("https://example.com", link)))
            val response = project.publish()
            assertProblem(response, 422, "publish_invalid")
            assertThat(response)
                .bodyJson()
                .extractingPath("$.errors[*].field")
                .asArray()
                .containsExactly("links[1]")
        }
        assertThat(publicList()).bodyJson().extractingPath("$.totalItems").isEqualTo(0)

        val good =
            listOf(
                "http://localhost:8080/a?b=c#d",
                "HTTPS://例え.jp/ü",
                "https://user:secret@my_host.example.com:65535",
                "http://127.0.0.1",
                "http://[::1]:3000/",
            )
        project.save(Draft(links = good))
        assertThat(project.publish()).hasStatusOk()
    }

    @Test
    fun `unpublish, discard and delete work on projects`() {
        val project = newProject()
        project.save(Draft())
        assertProblem(project.act("unpublish"), 409, "action_not_allowed")
        project.publish()
        assertProblem(project.delete(), 409, "action_not_allowed")
        project.save(Draft(name = "Changed", techTags = emptyList()))

        assertThat(project.act("discard")).bodyJson().isLenientlyEqualTo("""{"status": "published"}""")
        assertThat(project.read()).bodyJson().isLenientlyEqualTo("""{"name": "Tool", "techTags": ["Kotlin"]}""")

        assertThat(project.act("unpublish")).bodyJson().isLenientlyEqualTo("""{"status": "draft"}""")
        assertThat(publicList()).bodyJson().extractingPath("$.totalItems").isEqualTo(0)
        assertThat(project.read()).bodyJson().extractingPath("$.status").isEqualTo("draft")

        assertThat(project.delete()).hasStatus(204)
        assertProblem(project.read(), 404, "item_not_found")
    }

    @Test
    fun `listing and reading projects are observed`() {
        val project = newProject()
        InMemorySpans.exporter.reset()

        mvc.send(HttpMethod.GET, "/api/admin/projects")
        project.read()

        assertThat(InMemorySpans.exporter.finishedSpanItems.map { it.name })
            .containsOnlyOnce("projects.admin.list", "projects.admin.get")
    }

    @Test
    fun `creating and saving are observed without any content`() {
        InMemorySpans.exporter.reset()

        val project = newProject()
        project.save(Draft(name = "secret-name", description = "secret-description"))
        project.save(Draft(name = "secret-other"), revision = 0)

        val spans = InMemorySpans.exporter.finishedSpanItems.toList()
        val created = spans.single { it.name == "content.create" }
        val saves = spans.filter { it.name == "content.save" }
        assertThat(saves.map { it.attribute("outcome") }).containsExactly("committed", "conflict")
        assertThat(created.attribute("outcome")).isEqualTo("committed")
        listOf(created, saves.first()).forEach {
            assertThat(it.attribute("content.kind")).isEqualTo("project")
            assertThat(it.attribute("content.item_id")).isEqualTo(project.id.toString())
            assertThat(it.attribute("user.id")).isEqualTo("99")
        }
        assertThat(saves.first().attribute("content.revision")).isEqualTo("1")
        assertThat(spans.toString()).doesNotContain("secret-", project.token)
    }

    private fun SpanData.attribute(key: String) = attributes.get(AttributeKey.stringKey(key))

    @Test
    fun `moving is observed with its outcome`() {
        val project = newProjectId()
        InMemorySpans.exporter.reset()

        move(project, "up")
        move(Int.MAX_VALUE, "up")

        val spans = InMemorySpans.exporter.finishedSpanItems.filter { it.name == "project.move" }
        assertThat(spans.map { it.attribute("outcome") }).containsExactly("committed", "rejected")
        assertThat(spans.first().attribute("content.kind")).isEqualTo("project")
        assertThat(spans.first().attribute("content.item_id")).isEqualTo(project.toString())
        assertThat(spans.first().attribute("user.id")).isEqualTo("99")
    }

    @Test
    fun `a reader gets 403 and a signed out visitor 401`() {
        val project = newProject()
        val uri = "/api/admin/projects"
        val requests =
            listOf(
                HttpMethod.GET to uri,
                HttpMethod.POST to uri,
                HttpMethod.GET to "$uri/${project.id}",
                HttpMethod.PUT to "$uri/${project.id}/draft",
                HttpMethod.PUT to "$uri/${project.id}/position",
            )

        requests.forEach { (method, path) ->
            assertThat(mvc.send(method, path, lockToken = project.token, user = signedIn(admin = false)))
                .hasStatus(403)
            assertThat(mvc.send(method, path, lockToken = project.token, user = null)).hasStatus(401)
        }
    }

    private fun newProjectId(): Int = mvc.send(HttpMethod.POST, "/api/admin/projects").read("$.id")

    private fun move(
        id: Int,
        direction: String,
    ) = mvc.send(HttpMethod.PUT, "/api/admin/projects/$id/position", """{"direction": "$direction"}""")

    private fun order(): List<Int> = mvc.send(HttpMethod.GET, "/api/admin/projects").read("$.items[*].id")

    private fun publicList() = mvc.send(HttpMethod.GET, "/api/projects", user = null)

    private fun lock(id: Int): String =
        mvc.send(HttpMethod.POST, "/api/admin/content/$id/lock", """{"takeOver": false}""").read("$.token")

    /** A new project, whose edit lock the test holds. */
    private fun newProject(): Project {
        val id = mvc.send(HttpMethod.POST, "/api/admin/projects").read<Int>("$.id")
        return Project(id, lock(id))
    }

    private data class Draft(
        val name: String = "Tool",
        val summary: String = "Short",
        val description: String = "Long",
        val techTags: List<String> = listOf("Kotlin"),
        val links: List<String> = listOf("https://example.com/tool"),
    )

    private inner class Project(
        val id: Int,
        val token: String,
    ) {
        private var revision = 0

        fun save(
            draft: Draft,
            revision: Int = this.revision,
            token: String = this.token,
        ): MvcTestResult {
            fun List<String>.json() = joinToString(prefix = "[", postfix = "]") { "\"$it\"" }
            val body =
                with(draft) {
                    """
                    {"revision": $revision, "name": "$name", "summary": "$summary", "description": "$description",
                     "techTags": ${techTags.json()}, "links": ${links.json()}}
                    """
                }
            val response = mvc.send(HttpMethod.PUT, "/api/admin/projects/$id/draft", body, token)
            if (response.response.status == 200) this.revision = response.read("$.revision")
            return response
        }

        fun publish() =
            mvc.send(HttpMethod.POST, "/api/admin/content/$id/publish", """{"revision": $revision}""", token)

        fun act(action: String): MvcTestResult {
            val response = mvc.send(HttpMethod.POST, "/api/admin/content/$id/$action", lockToken = token)
            if (action == "discard" && response.response.status == 200) revision = response.read("$.revision")
            return response
        }

        fun delete() = mvc.send(HttpMethod.DELETE, "/api/admin/content/$id", lockToken = token)

        fun read() = mvc.send(HttpMethod.GET, "/api/admin/projects/$id")
    }

    private fun awaitBlocked(count: Int) {
        val blocked =
            "SELECT COUNT(*) FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'"
        val deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(10)
        // A new connection each time, outside the transaction that holds the lock.
        while (CompletableFuture.supplyAsync { jdbc.sql(blocked).query(Int::class.java).single() }.join() < count) {
            check(System.nanoTime() < deadline) { "The requests never got to wait" }
            Thread.sleep(10)
        }
    }

    private fun assertProblem(
        response: MvcTestResult,
        status: Int,
        code: String,
    ) {
        assertThat(response).hasStatus(status).hasContentType(MediaType.APPLICATION_PROBLEM_JSON)
        assertThat(response).bodyJson().extractingPath("$.code").isEqualTo(code)
    }

    private fun <T> MvcTestResult.read(path: String): T = JsonPath.read(response.contentAsString, path)
}
