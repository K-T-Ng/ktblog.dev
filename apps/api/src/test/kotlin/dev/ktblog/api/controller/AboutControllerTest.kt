package dev.ktblog.api.controller

import com.jayway.jsonpath.JsonPath
import io.opentelemetry.api.common.AttributeKey
import io.opentelemetry.sdk.trace.data.SpanData
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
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

@SpringBootTest
@AutoConfigureMockMvc
@Import(InMemorySpans::class)
class AboutControllerTest(
    @Autowired private val mvc: MockMvcTester,
    @Autowired private val jdbc: JdbcClient,
) {
    /** Other tests empty `content_items`, so each test makes the About page it starts from. */
    @BeforeEach
    fun createAbout() {
        deleteAbout()
        val id =
            jdbc
                .sql("INSERT INTO content_items (kind) VALUES ('about') RETURNING id")
                .query(Long::class.java)
                .single()
        listOf("about_draft", "about_page").forEach {
            jdbc
                .sql("""INSERT INTO $it (item_id, body, stack) VALUES (?, 'Hello', ?::jsonb)""")
                .params(id, """[{"name": "backend", "items": ["Kotlin"]}]""")
                .update()
        }
    }

    @AfterEach
    fun deleteAbout() {
        jdbc.sql("DELETE FROM content_items WHERE kind = 'about'").update()
    }

    @Test
    fun `anyone reads the About page`() {
        val response = publicAbout()

        assertThat(response).hasStatusOk()
        assertThat(response).bodyJson().isStrictlyEqualTo(
            """{"introduction": "Hello", "stack": [{"name": "backend", "items": ["Kotlin"]}]}""",
        )
    }

    @Test
    fun `the admin reads the working copy`() {
        assertThat(adminAbout()).bodyJson().isLenientlyEqualTo(
            """
            {"introduction": "Hello", "stack": [{"name": "backend", "items": ["Kotlin"]}], "revision": 0,
             "status": "published"}
            """,
        )
    }

    @Test
    fun `saving changes only the working copy, until it is published`() {
        val about = lockAbout()

        assertThat(about.save(CHANGED)).bodyJson().isLenientlyEqualTo(
            """{"revision": 1, "status": "published_with_changes"}""",
        )
        assertThat(adminAbout()).bodyJson().isLenientlyEqualTo(CHANGED_FIELDS)
        assertThat(publicAbout()).bodyJson().extractingPath("$.introduction").isEqualTo("Hello")

        assertThat(about.act("publish", """{"revision": 1}""")).bodyJson().isLenientlyEqualTo(
            """{"status": "published", "publishedAt": null, "updatedAt": null}""",
        )
        assertThat(publicAbout()).bodyJson().isStrictlyEqualTo(CHANGED_FIELDS)
    }

    @Test
    fun `a change of the stack alone counts, and saving it back returns to published`() {
        val about = lockAbout()

        assertThat(about.save(draft(stack = "[]")))
            .bodyJson()
            .extractingPath("$.status")
            .isEqualTo("published_with_changes")
        assertThat(about.save(draft())).bodyJson().extractingPath("$.status").isEqualTo("published")
    }

    @Test
    fun `the same save again succeeds, and an old revision or token is a conflict`() {
        val about = lockAbout()
        about.save(CHANGED)

        assertThat(about.save(CHANGED, revision = 0)).bodyJson().isLenientlyEqualTo("""{"revision": 1}""")
        assertProblem(about.save(draft(), revision = 0), 409, "revision_conflict")
        assertProblem(about.save(draft(), token = "00000000-0000-0000-0000-000000000000"), 409, "edit_lock_lost")
    }

    @Test
    fun `discarding brings back the published version`() {
        val about = lockAbout()
        about.save(CHANGED)

        assertThat(about.act("discard")).bodyJson().isLenientlyEqualTo("""{"revision": 2, "status": "published"}""")
        assertThat(adminAbout()).bodyJson().isLenientlyEqualTo("""{"introduction": "Hello"}""")
    }

    @Test
    fun `the About page cannot be unpublished or deleted`() {
        val about = lockAbout()

        assertProblem(about.act("unpublish"), 409, "action_not_allowed")
        val deleted = mvc.send(HttpMethod.DELETE, "/api/admin/content/${about.id}", lockToken = about.token)
        assertProblem(deleted, 409, "action_not_allowed")
        // About cannot be unpublished, so the message must not advise it.
        assertThat(deleted).bodyJson().extractingPath("$.detail").isEqualTo("A public item cannot be deleted")
        assertThat(publicAbout()).hasStatusOk()
    }

    @Test
    fun `publishing needs an introduction, and a name and items for each group`() {
        val about = lockAbout()
        about.save(
            draft(
                introduction = " ",
                stack = """[{"name": "", "items": []}, {"name": "ops", "items": ["Caddy", " "]}]""",
            ),
        )

        val response = about.act("publish", """{"revision": 1}""")

        assertProblem(response, 422, "publish_invalid")
        assertThat(response)
            .bodyJson()
            .extractingPath("$.errors[*].field")
            .asArray()
            .containsExactly("introduction", "stack[0].name", "stack[0].items", "stack[1].items[1]")
        assertThat(publicAbout()).bodyJson().extractingPath("$.introduction").isEqualTo("Hello")
    }

    @Test
    fun `fields over their limits are rejected, and nothing is written`() {
        val about = lockAbout()

        listOf(
            draft(introduction = "a".repeat(200_001)),
            draft(introduction = "\\u0000"),
            draft(stack = groups(11)),
            draft(stack = groups(1, items = 21)),
            draft(stack = groups(1, name = "a".repeat(51))),
            draft(stack = groups(1, item = "a".repeat(51))),
            draft(stack = groups(1, name = "\\u0000")),
            draft(stack = groups(1, item = "\\u0000")),
            draft(stack = "[null]"),
            draft(stack = """[{"name": "ops", "items": [null]}]"""),
            draft(stack = "null"),
        ).forEach { assertThat(about.save(it)).hasStatus(400) }
        assertThat(adminAbout()).bodyJson().extractingPath("$.revision").isEqualTo(0)

        val full = groups(10, items = 20, name = "a".repeat(50), item = "a".repeat(50))
        assertThat(about.save(draft(introduction = "a".repeat(200_000), stack = full))).hasStatusOk()
    }

    @Test
    fun `reads and writes are observed without any content`() {
        InMemorySpans.exporter.reset()

        publicAbout()
        val about = lockAbout()
        about.save(draft(introduction = "secret-introduction"))

        val spans = InMemorySpans.exporter.finishedSpanItems.toList()
        assertThat(spans.map { it.name }).containsOnlyOnce("about.get", "about.admin.get", "content.save")
        val save = spans.single { it.name == "content.save" }
        assertThat(save.attribute("outcome")).isEqualTo("committed")
        assertThat(save.attribute("content.kind")).isEqualTo("about")
        assertThat(save.attribute("content.item_id")).isEqualTo(about.id.toString())
        assertThat(save.attribute("content.revision")).isEqualTo("1")
        assertThat(save.attribute("user.id")).isEqualTo("99")
        assertThat(spans.toString()).doesNotContain("secret-", about.token)
    }

    @Test
    fun `only the admin reads and saves the working copy`() {
        val requests =
            listOf(HttpMethod.GET to "/api/admin/about", HttpMethod.PUT to "/api/admin/about/draft")

        requests.forEach { (method, path) ->
            assertThat(mvc.send(method, path, user = signedIn(admin = false))).hasStatus(403)
            assertThat(mvc.send(method, path, user = null)).hasStatus(401)
        }
    }

    private fun publicAbout() = mvc.send(HttpMethod.GET, "/api/about", user = null)

    private fun adminAbout() = mvc.send(HttpMethod.GET, "/api/admin/about")

    /** The About page, whose edit lock the test holds. */
    private fun lockAbout(): About {
        val id = JsonPath.read<Int>(adminAbout().response.contentAsString, "$.id")
        val lock = mvc.send(HttpMethod.POST, "/api/admin/content/$id/lock", """{"takeOver": false}""")
        return About(id, JsonPath.read(lock.response.contentAsString, "$.token"))
    }

    private fun draft(
        introduction: String = "Hello",
        stack: String = """[{"name": "backend", "items": ["Kotlin"]}]""",
    ) = """"introduction": "$introduction", "stack": $stack"""

    private fun groups(
        count: Int,
        items: Int = 1,
        name: String = "ops",
        item: String = "Caddy",
    ): String {
        val names = List(items) { "\"$item\"" }.joinToString()
        return List(count) { """{"name": "$name", "items": [$names]}""" }.joinToString(prefix = "[", postfix = "]")
    }

    private fun SpanData.attribute(key: String) = attributes.get(AttributeKey.stringKey(key))

    private fun assertProblem(
        response: MvcTestResult,
        status: Int,
        code: String,
    ) {
        assertThat(response).hasStatus(status).hasContentType(MediaType.APPLICATION_PROBLEM_JSON)
        assertThat(response).bodyJson().extractingPath("$.code").isEqualTo(code)
    }

    private inner class About(
        val id: Int,
        val token: String,
    ) {
        private var revision = 0

        fun save(
            fields: String,
            revision: Int = this.revision,
            token: String = this.token,
        ): MvcTestResult {
            val body = """{"revision": $revision, $fields}"""
            val result = mvc.send(HttpMethod.PUT, "/api/admin/about/draft", body, token)
            if (result.response.status == 200) {
                this.revision = JsonPath.read<Int>(result.response.contentAsString, "$.revision")
            }
            return result
        }

        fun act(
            action: String,
            body: String? = null,
        ) = mvc.send(HttpMethod.POST, "/api/admin/content/$id/$action", body, token)
    }

    private companion object {
        const val CHANGED_FIELDS =
            """{"introduction": "**New**", "stack": [{"name": "data", "items": ["PostgreSQL", "Liquibase"]}]}"""
        val CHANGED = CHANGED_FIELDS.removeSurrounding("{", "}")
    }
}
