package dev.ktblog.api.controller

import dev.ktblog.api.testsupport.InMemoryTelemetry
import dev.ktblog.api.testsupport.assertProblem
import dev.ktblog.api.testsupport.attribute
import dev.ktblog.api.testsupport.awaitBlocked
import dev.ktblog.api.testsupport.countOnNewConnection
import dev.ktblog.api.testsupport.read
import dev.ktblog.api.testsupport.send
import dev.ktblog.api.testsupport.signedIn
import dev.ktblog.api.testsupport.takeLock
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
import org.springframework.test.web.servlet.assertj.MockMvcTester
import org.springframework.test.web.servlet.assertj.MvcTestResult
import org.springframework.transaction.PlatformTransactionManager
import org.springframework.transaction.support.TransactionTemplate
import java.util.UUID
import java.util.concurrent.Callable
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

@SpringBootTest
@AutoConfigureMockMvc
@Import(InMemoryTelemetry::class)
class ContentLifecycleControllerTest(
    @Autowired private val mvc: MockMvcTester,
    @Autowired private val jdbc: JdbcClient,
    @Autowired private val transactionManager: PlatformTransactionManager,
) {
    @BeforeEach
    fun deleteContent() {
        jdbc.sql("DELETE FROM content_items").update()
    }

    @Test
    fun `publishing makes the post public with the time of the first publish`() {
        val post = newPost()

        val published = post.publish()

        assertThat(published).hasStatusOk()
        assertThat(published).bodyJson().isLenientlyEqualTo("""{"status": "published", "updatedAt": null}""")
        assertThat(public("hello")).bodyJson().isLenientlyEqualTo(
            """{"slug": "hello", "title": "Hello", "summary": "Short", "body": "# Hi", "updatedAt": null}""",
        )
        assertThat(public("hello").read<String>("$.publishedAt")).isEqualTo(published.read<String>("$.publishedAt"))
        assertThat(post.read()).bodyJson().isLenientlyEqualTo("""{"status": "published", "slugFixed": true}""")
    }

    @Test
    fun `publishing a change keeps publishedAt and sets updatedAt`() {
        val post = newPost()
        val first = post.publish()
        post.save(text = "# Changed")

        val second = post.publish()

        assertThat(second.read<String>("$.publishedAt")).isEqualTo(first.read<String>("$.publishedAt"))
        assertThat(public("hello")).bodyJson().extractingPath("$.body").isEqualTo("# Changed")
        assertThat(public("hello").read<String>("$.updatedAt")).isEqualTo(second.read<String>("$.updatedAt"))
        // Republishing the same content does not touch it.
        assertThat(post.publish().read<String>("$.updatedAt")).isEqualTo(second.read<String>("$.updatedAt"))
    }

    @Test
    fun `saving does not change what readers get`() {
        val post = newPost()
        post.publish()

        post.save(title = "Unfinished")

        assertThat(public("hello")).bodyJson().extractingPath("$.title").isEqualTo("Hello")
    }

    @Test
    fun `publishing a blank working copy names every field`() {
        val post = newPost()
        post.save(title = " ", slug = "", summary = "", text = "\\n")

        val response = post.publish()

        assertProblem(response, HttpStatus.UNPROCESSABLE_CONTENT, "publish_invalid")
        assertThat(response)
            .bodyJson()
            .extractingPath("$.errors[*].field")
            .asArray()
            .containsExactly("title", "slug", "summary", "body")
        assertThat(post.read()).bodyJson().extractingPath("$.status").isEqualTo("draft")
    }

    @Test
    fun `publishing needs a well formed slug`() {
        val post = newPost()

        listOf("Hello", "-hello", "hello-", "a--b", "a b", "héllo").forEach { slug ->
            post.save(slug = slug)
            val response = post.publish()
            assertProblem(response, HttpStatus.UNPROCESSABLE_CONTENT, "publish_invalid")
            assertThat(response).bodyJson().extractingPath("$.errors[0].field").isEqualTo("slug")
        }
        post.save(slug = "a-1-b2")
        assertThat(post.publish()).hasStatusOk()
    }

    @Test
    fun `publishing another revision or without the lock is 409`() {
        val post = newPost()

        assertProblem(post.publish(revision = 0), HttpStatus.CONFLICT, "revision_conflict")
        assertProblem(post.publish(token = UUID.randomUUID().toString()), HttpStatus.CONFLICT, "edit_lock_lost")
        assertThat(public("hello")).hasStatus(404)
    }

    @Test
    fun `two drafts may share a slug, and the first publish wins it`() {
        val first = newPost()
        val second = newPost()

        assertThat(first.publish()).hasStatusOk()

        assertProblem(second.publish(), HttpStatus.CONFLICT, "slug_taken")
        assertThat(second.read()).bodyJson().isLenientlyEqualTo("""{"status": "draft", "slugFixed": false}""")
    }

    @Test
    fun `of two drafts publishing one slug at once, one wins and the other gets slug_taken`() {
        val posts = listOf(newPost(), newPost())
        val executor = Executors.newFixedThreadPool(posts.size)

        // Holds back the inserts until both publishes have got that far.
        val submitted =
            TransactionTemplate(transactionManager).execute {
                jdbc.sql("LOCK TABLE posts IN SHARE MODE").update()
                val pending = posts.map { executor.submit(Callable { it.publish() }) }
                awaitBlocked(posts.size) { jdbc.countOnNewConnection(BLOCKED_INSERTS) }
                pending
            }
        val statuses = checkNotNull(submitted).map { it.get(10, TimeUnit.SECONDS) }
        executor.shutdown()

        assertThat(statuses.map { it.response.status }).containsExactlyInAnyOrder(200, 409)
        assertProblem(statuses.single { it.response.status == 409 }, HttpStatus.CONFLICT, "slug_taken")
    }

    @Test
    fun `the slug cannot change after the first publish`() {
        val post = newPost()
        post.publish()

        assertProblem(post.save(slug = "other"), HttpStatus.CONFLICT, "action_not_allowed")

        assertThat(post.read()).bodyJson().isLenientlyEqualTo("""{"slug": "hello", "revision": 1}""")
    }

    @Test
    fun `unpublishing hides the post, and publishing again keeps its first publish date`() {
        val post = newPost()
        val first = post.publish()
        post.save(text = "# Changed")

        val hidden = post.act("unpublish")

        assertThat(hidden).hasStatusOk()
        assertThat(hidden).bodyJson().isLenientlyEqualTo("""{"status": "draft", "updatedAt": null}""")
        assertThat(public("hello")).hasStatus(404)
        assertThat(mvc.send(HttpMethod.GET, "/api/posts", user = null).read<Int>("$.totalItems")).isZero()
        assertThat(post.read()).bodyJson().isLenientlyEqualTo(
            """{"body": "# Changed", "status": "draft", "slugFixed": true}""",
        )
        // The hidden post keeps its slug.
        assertProblem(newPost().publish(), HttpStatus.CONFLICT, "slug_taken")
        assertThat(post.publish().read<String>("$.publishedAt")).isEqualTo(first.read<String>("$.publishedAt"))
        assertThat(public("hello")).bodyJson().extractingPath("$.body").isEqualTo("# Changed")
    }

    @Test
    fun `discarding changes restores what readers see as a new revision`() {
        val post = newPost()
        post.publish()
        post.save(title = "Changed", summary = "Other", text = "# Other")

        val discarded = post.act("discard")

        assertThat(discarded).hasStatusOk()
        assertThat(discarded).bodyJson().isLenientlyEqualTo("""{"revision": 3, "status": "published"}""")
        assertThat(post.read()).bodyJson().isLenientlyEqualTo(
            """{"title": "Hello", "summary": "Short", "body": "# Hi", "revision": 3, "status": "published"}""",
        )
    }

    @Test
    fun `deleting a draft removes it and frees its slug`() {
        val post = newPost()
        post.publish()
        post.act("unpublish")

        assertThat(post.delete()).hasStatus(204)

        assertProblem(post.read(), HttpStatus.NOT_FOUND, "item_not_found")
        assertProblem(post.delete(), HttpStatus.NOT_FOUND, "item_not_found")
        assertThat(newPost().publish()).hasStatusOk()
    }

    @Test
    fun `actions that the status does not allow are 409 action_not_allowed`() {
        val post = newPost()
        assertProblem(post.act("unpublish"), HttpStatus.CONFLICT, "action_not_allowed")
        assertProblem(post.act("discard"), HttpStatus.CONFLICT, "action_not_allowed")

        post.publish()
        assertProblem(post.delete(), HttpStatus.CONFLICT, "action_not_allowed")
        post.save(text = "# Changed")
        assertProblem(post.delete(), HttpStatus.CONFLICT, "action_not_allowed")

        post.act("unpublish")
        assertProblem(post.act("unpublish"), HttpStatus.CONFLICT, "action_not_allowed")
        assertProblem(post.act("discard"), HttpStatus.CONFLICT, "action_not_allowed")
        assertThat(post.read()).bodyJson().extractingPath("$.body").isEqualTo("# Changed")
    }

    @Test
    fun `every action needs the lock`() {
        val post = newPost()
        post.publish()
        val other = UUID.randomUUID().toString()

        assertProblem(post.act("unpublish", other), HttpStatus.CONFLICT, "edit_lock_lost")
        assertProblem(post.act("discard", other), HttpStatus.CONFLICT, "edit_lock_lost")
        assertProblem(post.delete(other), HttpStatus.CONFLICT, "edit_lock_lost")
        assertThat(public("hello")).hasStatusOk()
    }

    @Test
    fun `a reader gets 403 and a signed out visitor 401`() {
        val post = newPost()
        val uri = "/api/admin/content/${post.id}"
        val requests =
            listOf(
                Triple(HttpMethod.POST, "$uri/publish", """{"revision": 1}"""),
                Triple(HttpMethod.POST, "$uri/unpublish", null),
                Triple(HttpMethod.POST, "$uri/discard", null),
                Triple(HttpMethod.DELETE, uri, null),
            )

        requests.forEach { (method, path, body) ->
            assertThat(mvc.send(method, path, body, post.token, signedIn(admin = false))).hasStatus(403)
            assertThat(mvc.send(method, path, body, post.token, user = null)).hasStatus(401)
        }
    }

    @Test
    fun `every action is observed with its outcome`() {
        val post = newPost()
        InMemoryTelemetry.spans.reset()

        post.publish()
        post.act("discard")
        post.delete()
        post.act("unpublish")
        post.delete()

        val spans = InMemoryTelemetry.spans.finishedSpanItems.filter { it.name.startsWith("content.") }
        assertThat(spans.map { it.name to it.attribute("outcome") }).containsExactly(
            "content.publish" to "committed",
            "content.discard" to "committed",
            "content.delete" to "conflict",
            "content.unpublish" to "committed",
            "content.delete" to "committed",
        )
        // Publishing names the revision, discarding makes the next one, the others act on it.
        assertThat(spans.map { it.attribute("content.revision") }).containsExactly("1", "2", "2", "2", "2")
        spans.forEach {
            assertThat(it.attribute("content.kind")).isEqualTo("post")
            assertThat(it.attribute("content.item_id")).isEqualTo(post.id.toString())
            assertThat(it.attribute("user.id")).isEqualTo("99")
        }
    }

    /** A post with a complete working copy, whose edit lock the test holds. */
    private fun newPost(slug: String = "hello"): Post {
        val id = mvc.send(HttpMethod.POST, "/api/admin/posts").read<Int>("$.id")
        return Post(id, mvc.takeLock(id), slug).also { assertThat(it.save()).hasStatusOk() }
    }

    private inner class Post(
        val id: Int,
        val token: String,
        private val slug: String,
    ) {
        var revision = 0
            private set

        fun save(
            title: String = "Hello",
            slug: String = this.slug,
            summary: String = "Short",
            text: String = "# Hi",
        ): MvcTestResult {
            val draft =
                """
                {"revision": $revision, "title": "$title", "slug": "$slug", "summary": "$summary", "body": "$text"}
                """
            val response = mvc.send(HttpMethod.PUT, "/api/admin/posts/$id/draft", draft, token)
            if (response.response.status == 200) revision++
            return response
        }

        fun publish(
            revision: Int = this.revision,
            token: String = this.token,
        ) = mvc.send(HttpMethod.POST, "/api/admin/content/$id/publish", """{"revision": $revision}""", token)

        fun act(
            action: String,
            token: String = this.token,
        ): MvcTestResult {
            val response = mvc.send(HttpMethod.POST, "/api/admin/content/$id/$action", lockToken = token)
            if (action == "discard" && response.response.status == 200) revision++
            return response
        }

        fun delete(token: String = this.token) =
            mvc.send(HttpMethod.DELETE, "/api/admin/content/$id", lockToken = token)

        fun read() = mvc.send(HttpMethod.GET, "/api/admin/posts/$id")
    }

    private fun public(slug: String) = mvc.send(HttpMethod.GET, "/api/posts/$slug", user = null)

    private companion object {
        const val BLOCKED_INSERTS =
            "SELECT COUNT(*) FROM pg_locks WHERE relation = 'posts'::regclass AND NOT granted"
    }
}
