package dev.ktblog.api.controller

import dev.ktblog.api.domain.SignedInUser
import dev.ktblog.api.testsupport.InMemoryTelemetry
import dev.ktblog.api.testsupport.assertProblem
import dev.ktblog.api.testsupport.attribute
import dev.ktblog.api.testsupport.awaitBlocked
import dev.ktblog.api.testsupport.countOnNewConnection
import dev.ktblog.api.testsupport.read
import dev.ktblog.api.testsupport.send
import dev.ktblog.api.testsupport.signedIn
import jakarta.persistence.EntityManagerFactory
import org.assertj.core.api.Assertions.assertThat
import org.hibernate.SessionFactory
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
import org.springframework.transaction.PlatformTransactionManager
import org.springframework.transaction.support.TransactionTemplate
import java.util.concurrent.CompletableFuture

private const val ADMIN_GITHUB_ID = "1001"

@SpringBootTest
@AutoConfigureMockMvc
@Import(InMemoryTelemetry::class)
class CommentControllerTest(
    @Autowired private val mvc: MockMvcTester,
    @Autowired private val jdbc: JdbcClient,
    @Autowired private val entityManagerFactory: EntityManagerFactory,
    @Autowired private val transactionManager: PlatformTransactionManager,
) {
    @BeforeEach
    fun seed() {
        // Deleting an item removes its post and comments too.
        jdbc.sql("DELETE FROM content_items").update()
        jdbc.sql("DELETE FROM users WHERE provider_user_id LIKE 'comment-%'").update()
        insertPost("visible")
    }

    @Test
    fun `a user posts a comment, which everybody then reads`() {
        val ada = newUser("Ada")

        val created = comment(ada, "  First!\n")

        assertThat(created).hasStatus(HttpStatus.CREATED)
        val id: Int = created.read("$.id")
        val response = list()
        assertThat(response).hasStatusOk()
        val createdAt: String = response.read("$.threads[0].comment.createdAt")
        assertThat(response).bodyJson().isStrictlyEqualTo(
            """
            {"threads": [{"comment": {"id": $id, "body": "First!",
              "commenter": {"displayName": "Ada", "avatarUrl": null, "admin": false},
              "createdAt": "$createdAt", "editedAt": null, "replyingTo": null, "mine": false},
              "replies": []}], "nextThrough": null}
            """,
        )
        assertThat(list(viewer = ada).read<Boolean>("$.threads[0].comment.mine")).isTrue()
    }

    @Test
    fun `threads and replies are listed oldest first, and a reply to a reply lands in the same thread`() {
        val ada = newUser("Ada")
        val bob = newUser("Bob")
        val first = posted(ada, "first")
        val second = posted(bob, "second")
        val reply = posted(bob, "reply", replyToId = first)

        val replyToReply = posted(ada, "reply to reply", replyToId = reply)

        val response = list()
        assertThat(response.read<List<Int>>("$.threads[*].comment.id")).containsExactly(first, second)
        assertThat(response.read<List<Int>>("$.threads[0].replies[*].id")).containsExactly(reply, replyToReply)
        assertThat(response.read<List<Int>>("$.threads[1].replies")).isEmpty()
        assertThat(response.read<String?>("$.threads[0].replies[0].replyingTo")).isNull()
        assertThat(response.read<String?>("$.threads[0].replies[1].replyingTo")).isEqualTo("Bob")
    }

    @Test
    fun `a reply to a comment that is not on the post answers 404 and stores nothing`() {
        val ada = newUser("Ada")
        insertPost("other")
        val elsewhere: Int = comment(ada, slug = "other").read("$.id")

        listOf(elsewhere, elsewhere + 1000).forEach { target ->
            assertProblem(comment(ada, replyToId = target), HttpStatus.NOT_FOUND, "comment_not_found")
        }

        assertThat(list().read<List<Any>>("$.threads")).isEmpty()
    }

    @Test
    fun `the first 20 threads are shown, and nextThrough adds 20 more`() {
        val ids = insertThreads(newUser("Ada"), 45)

        val first = list()
        assertShown(first, ids.take(20), nextThrough = ids[39])

        val second = list(through = ids[39])
        assertShown(second, ids.take(40), nextThrough = ids[44])

        assertShown(list(through = ids[44]), ids, nextThrough = null)
    }

    @Test
    fun `through reaches the thread that contains the comment, whether it names the thread or a reply`() {
        val ada = newUser("Ada")
        val ids = insertThreads(ada, 30)
        val reply = posted(newUser("Bob"), "late reply", replyToId = ids[24])

        listOf(ids[24], reply).forEach { through ->
            assertShown(list(through = through), ids.take(25), nextThrough = ids[29])
        }
        // A thread within the first 20 and an unknown id change nothing.
        listOf(ids[3], reply + 1000).forEach { through ->
            assertShown(list(through = through), ids.take(20), nextThrough = ids[29])
        }
    }

    @Test
    fun `through reaches a deleted comment too, also the one that nextThrough names`() {
        val ids = insertThreads(newUser("Ada"), 45)
        val reply = posted(newUser("Bob"), "reply", replyToId = ids[24])
        delete(ids[39])
        delete(reply)

        assertShown(list(through = ids[39]), ids.take(40), nextThrough = ids[44])
        assertShown(list(through = reply), ids.take(25), nextThrough = ids[44])
    }

    @Test
    fun `through naming a comment of another post is ignored`() {
        val ada = newUser("Ada")
        val ids = insertThreads(ada, 25)
        insertPost("other")
        val elsewhere: Int = comment(newUser("Bob"), slug = "other").read("$.id")

        assertShown(list(through = elsewhere), ids.take(20), nextThrough = ids[24])
    }

    @Test
    fun `a deleted comment cannot be answered, and replies to it no longer name its commenter`() {
        val ada = newUser("Ada")
        val thread = posted(ada, "thread")
        val reply = posted(newUser("Bob"), "reply", replyToId = thread)
        posted(ada, "reply to reply", replyToId = reply)
        delete(reply)

        assertProblem(comment(ada, replyToId = reply), HttpStatus.NOT_FOUND, "comment_not_found")
        assertThat(list().read<String?>("$.threads[0].replies[1].replyingTo")).isNull()
    }

    @Test
    fun `the number of queries does not grow with the comments`() {
        val statistics = entityManagerFactory.unwrap(SessionFactory::class.java).statistics
        statistics.isStatisticsEnabled = true
        try {
            fun queriesToList(): Long {
                statistics.clear()
                assertThat(list()).hasStatusOk()
                return statistics.prepareStatementCount
            }
            val thread = insertThreads(newUser("Ada"), 1).single()
            posted(newUser("Bob"), "reply", replyToId = thread)
            val few = queriesToList()

            repeat(
                5,
            ) { posted(newUser("Reader$it"), "reply", replyToId = insertThreads(newUser("Writer$it"), 1).single()) }

            assertThat(queriesToList()).isEqualTo(few)
        } finally {
            statistics.isStatisticsEnabled = false
        }
    }

    @Test
    fun `the admin's comments carry the admin flag`() {
        posted(newUser("Owner", admin = true, providerUserId = ADMIN_GITHUB_ID), "from the author")

        assertThat(list().read<Boolean>("$.threads[0].comment.commenter.admin")).isTrue()
    }

    @Test
    fun `a sixth comment within 10 minutes answers 429 with the time to wait`() {
        val ada = newUser("Ada")
        insertThreads(ada, 5, age = "4 minutes")

        val response = comment(ada)

        assertProblem(response, HttpStatus.TOO_MANY_REQUESTS, "rate_limited")
        assertThat(response.read<Int>("$.retryAfterSeconds")).isBetween(350, 360)
    }

    @Test
    fun `a twenty-first comment within 24 hours answers 429 with the time to wait`() {
        val ada = newUser("Ada")
        insertThreads(ada, 19, age = "2 hours")
        insertThreads(ada, 1, age = "23 hours")

        val response = comment(ada)

        assertProblem(response, HttpStatus.TOO_MANY_REQUESTS, "rate_limited")
        assertThat(response.read<Int>("$.retryAfterSeconds")).isBetween(3590, 3600)
    }

    @Test
    fun `deleted comments count for the rate limit`() {
        val ada = newUser("Ada")
        insertThreads(ada, 5)
        jdbc.sql("UPDATE comments SET body = NULL, deleted_at = now()").update()

        assertProblem(comment(ada), HttpStatus.TOO_MANY_REQUESTS, "rate_limited")
    }

    @Test
    fun `the rate limit does not apply to the admin`() {
        val owner = newUser("Owner", admin = true, providerUserId = ADMIN_GITHUB_ID)
        insertThreads(owner, 20)

        assertThat(comment(owner)).hasStatus(HttpStatus.CREATED)
    }

    @Test
    fun `parallel posts cannot pass the rate limit together`() {
        val ada = newUser("Ada")
        insertThreads(ada, 4)

        // Holding the user's row makes both posts wait at the same point before either counts.
        val posts =
            checkNotNull(
                TransactionTemplate(transactionManager).execute {
                    jdbc
                        .sql("SELECT id FROM users WHERE id = :id FOR UPDATE")
                        .param("id", ada.userId)
                        .query()
                        .listOfRows()
                    val posts = List(2) { CompletableFuture.supplyAsync { comment(ada).response.status } }
                    awaitBlocked(2) {
                        jdbc.countOnNewConnection(
                            "SELECT count(*) FROM pg_stat_activity " +
                                "WHERE datname = current_database() AND wait_event_type = 'Lock'",
                        )
                    }
                    posts
                },
            )

        assertThat(posts.map { it.join() }).containsExactlyInAnyOrder(201, 429)
    }

    @Test
    fun `a body must have 1 to 2000 characters after trimming`() {
        val ada = newUser("Ada")

        listOf("", " \n ", "a".repeat(2001), "a\\u0000b").forEach {
            assertThat(comment(ada, it)).hasStatus(HttpStatus.BAD_REQUEST)
        }

        assertThat(comment(ada, "  " + "a".repeat(2000) + "  ")).hasStatus(HttpStatus.CREATED)
    }

    @Test
    fun `a signed-out caller and a user who no longer exists get 401 when posting`() {
        val gone = newUser("Gone")
        jdbc.sql("DELETE FROM users WHERE id = :id").param("id", gone.userId).update()

        assertThat(comment(null)).hasStatus(HttpStatus.UNAUTHORIZED)
        assertProblem(comment(gone), HttpStatus.UNAUTHORIZED, "user_not_found")
    }

    @Test
    fun `a hidden or unknown post answers 404, and publishing brings its comments back`() {
        val ada = newUser("Ada")
        posted(ada, "kept")
        jdbc.sql("UPDATE posts SET visible = FALSE WHERE slug = 'visible'").update()

        listOf("visible", "missing").forEach { slug ->
            assertProblem(list(slug), HttpStatus.NOT_FOUND, "post_not_found")
            assertProblem(comment(ada, slug = slug), HttpStatus.NOT_FOUND, "post_not_found")
        }

        jdbc.sql("UPDATE posts SET visible = TRUE WHERE slug = 'visible'").update()
        assertThat(list().read<List<String>>("$.threads[*].comment.body")).containsExactly("kept")
    }

    @Test
    fun `listing and posting are observed, without the text`() {
        val ada = newUser("Ada")
        InMemoryTelemetry.spans.reset()

        val id = posted(ada, "secret words")
        list()

        val spans = InMemoryTelemetry.spans.finishedSpanItems
        val create = spans.single { it.name == "comment.create" }
        assertThat(create.attribute("outcome")).isEqualTo("committed")
        assertThat(create.attribute("user.id")).isEqualTo(ada.userId.toString())
        assertThat(create.attribute("comment.id")).isEqualTo(id.toString())
        assertThat(spans.map { it.name }).contains("comments.list")
        assertThat(spans.toString()).doesNotContain("secret words")
    }

    private fun posted(
        user: Authentication,
        body: String,
        replyToId: Int? = null,
    ): Int {
        val response = comment(user, body, replyToId)
        assertThat(response).hasStatus(HttpStatus.CREATED)
        return response.read("$.id")
    }

    /** Top-level comments written straight to the database, which the rate limit does not stop. */
    private fun insertThreads(
        user: Authentication,
        count: Int,
        age: String = "0 seconds",
    ): List<Int> =
        List(count) {
            jdbc
                .sql(
                    """
                    INSERT INTO comments (item_id, user_id, body, created_at)
                    SELECT item_id, :user, 'Hello', now() - CAST(:age AS interval) FROM posts WHERE slug = 'visible'
                    RETURNING id
                    """,
                ).param("user", user.userId)
                .param("age", age)
                .query(Int::class.java)
                .single()
        }

    private fun delete(id: Int) {
        jdbc.sql("UPDATE comments SET body = NULL, deleted_at = now() WHERE id = :id").param("id", id).update()
    }

    private fun assertShown(
        response: MvcTestResult,
        threads: List<Int>,
        nextThrough: Int?,
    ) {
        assertThat(response).hasStatusOk()
        assertThat(response.read<List<Int>>("$.threads[*].comment.id")).isEqualTo(threads)
        assertThat(response.read<Int?>("$.nextThrough")).isEqualTo(nextThrough)
    }

    private fun comment(
        user: Authentication?,
        body: String = "Hello",
        replyToId: Int? = null,
        slug: String = "visible",
    ): MvcTestResult {
        val json = """{"body": "${body.replace("\n", "\\n")}", "replyToId": $replyToId}"""
        return mvc.send(HttpMethod.POST, "/api/posts/$slug/comments", json, user = user)
    }

    private fun list(
        slug: String = "visible",
        through: Int? = null,
        viewer: Authentication? = null,
    ): MvcTestResult {
        val request = mvc.get().uri("/api/posts/$slug/comments")
        through?.let { request.param("through", it.toString()) }
        viewer?.let { request.with(authentication(it)) }
        return request.exchange()
    }

    private fun newUser(
        name: String,
        admin: Boolean = false,
        providerUserId: String = "comment-$name",
    ) = signedIn(
        admin = admin,
        userId =
            jdbc
                .sql(
                    """
                    INSERT INTO users (provider, provider_user_id, display_name) VALUES ('github', :id, :name)
                    ON CONFLICT (provider, provider_user_id) DO UPDATE SET display_name = EXCLUDED.display_name
                    RETURNING id
                    """,
                ).param("id", providerUserId)
                .param("name", name)
                .query(Long::class.java)
                .single(),
    )

    private val Authentication.userId get() = (principal as SignedInUser).userId

    private fun insertPost(slug: String) {
        jdbc
            .sql(
                """
                WITH item AS (INSERT INTO content_items (kind) VALUES ('post') RETURNING id)
                INSERT INTO posts (item_id, title, slug, summary, body, published_at, visible)
                SELECT id, 'Title', :slug, 'Summary', 'Body', now(), TRUE FROM item
                """,
            ).param("slug", slug)
            .update()
    }
}
