package dev.ktblog.api.controller

import dev.ktblog.api.testsupport.InMemoryTelemetry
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
import org.springframework.test.web.servlet.assertj.MockMvcTester
import org.springframework.test.web.servlet.assertj.MvcTestResult

private const val ADMIN_GITHUB_ID = "1001"

@SpringBootTest
@AutoConfigureMockMvc
@Import(InMemoryTelemetry::class)
class AdminCommentControllerTest(
    @Autowired private val mvc: MockMvcTester,
    @Autowired private val jdbc: JdbcClient,
    @Autowired private val entityManagerFactory: EntityManagerFactory,
) {
    @BeforeEach
    fun seed() {
        jdbc.sql("DELETE FROM content_items").update()
        jdbc.sql("DELETE FROM bans").update()
        jdbc
            .sql("DELETE FROM users WHERE provider_user_id LIKE 'list-%' OR provider_user_id = :admin")
            .param("admin", ADMIN_GITHUB_ID)
            .update()
        insertPost("first")
    }

    @Test
    fun `comments and replies of all posts are listed newest first, without deleted ones`() {
        insertPost("second")
        val ada = newUser("Ada")
        val oldest = insertComment("first", ada, "oldest", age = "3 hours")
        insertComment("second", ada, "newest", age = "1 hour")
        insertComment("first", ada, "reply", age = "2 hours", replyTo = oldest)
        val deleted = insertComment("first", ada, "deleted", age = "0 hours")
        jdbc.sql("UPDATE comments SET body = NULL, deleted_at = now() WHERE id = :id").param("id", deleted).update()

        val response = comments()

        assertThat(response).hasStatusOk()
        assertThat(response.read<List<String>>("$.items[*].body")).containsExactly("newest", "reply", "oldest")
        assertThat(response.read<Int>("$.totalItems")).isEqualTo(3)
    }

    @Test
    fun `an item names the comment, its post and its commenter, but no provider user id`() {
        val ada = newUser("Ada")
        val id = insertComment("first", ada, "Hello")
        jdbc.sql("UPDATE comments SET edited_at = now() WHERE id = :id").param("id", id).update()

        val response = comments()

        val createdAt: String = response.read("$.items[0].createdAt")
        val editedAt: String = response.read("$.items[0].editedAt")
        assertThat(response).bodyJson().isStrictlyEqualTo(
            """
            {"items": [{"id": $id, "body": "Hello", "createdAt": "$createdAt", "editedAt": "$editedAt",
              "post": {"slug": "first", "title": "Title of first", "visible": true},
              "commenter": {"userId": $ada, "displayName": "Ada", "avatarUrl": null, "provider": "github",
                "admin": false, "banned": false}}],
              "page": 0, "size": 10, "totalItems": 1, "totalPages": 1}
            """,
        )
    }

    @Test
    fun `the list shows who is banned, who is the admin and which post is hidden`() {
        insertPost("hidden")
        jdbc.sql("UPDATE posts SET visible = FALSE WHERE slug = 'hidden'").update()
        insertComment("first", newUser("Ada"), "banned", age = "2 hours")
        insertComment("hidden", newUser("Owner", providerUserId = ADMIN_GITHUB_ID), "owner", age = "1 hour")
        jdbc.sql("INSERT INTO bans (provider, provider_user_id) VALUES ('github', 'list-Ada')").update()

        val response = comments()

        assertThat(response.read<List<Boolean>>("$.items[*].commenter.banned")).containsExactly(false, true)
        assertThat(response.read<List<Boolean>>("$.items[*].commenter.admin")).containsExactly(true, false)
        assertThat(response.read<List<Boolean>>("$.items[*].post.visible")).containsExactly(false, true)
    }

    @Test
    fun `the list is paginated`() {
        val ada = newUser("Ada")
        insertComment("first", ada, "older", age = "1 hour")
        insertComment("first", ada, "newer")

        val response = comments("?page=1&size=1")

        assertThat(response.read<List<String>>("$.items[*].body")).containsExactly("older")
        assertThat(response.read<Int>("$.totalPages")).isEqualTo(2)
        assertThat(comments("?size=51")).hasStatus(HttpStatus.BAD_REQUEST)
    }

    @Test
    fun `the number of queries does not grow with the comments`() {
        val statistics = entityManagerFactory.unwrap(SessionFactory::class.java).statistics
        statistics.isStatisticsEnabled = true
        try {
            fun queriesToList(): Long {
                statistics.clear()
                assertThat(comments()).hasStatusOk()
                return statistics.prepareStatementCount
            }
            insertComment("first", newUser("Ada"), "one")
            val few = queriesToList()

            repeat(5) {
                insertPost("more-$it")
                insertComment("more-$it", newUser("Reader$it"), "more")
            }

            assertThat(queriesToList()).isEqualTo(few)
        } finally {
            statistics.isStatisticsEnabled = false
        }
    }

    @Test
    fun `only the admin lists all comments, and the listing is observed`() {
        val ada = signedIn(admin = false, userId = newUser("Ada"))
        InMemoryTelemetry.spans.reset()

        assertThat(mvc.send(HttpMethod.GET, "/api/admin/comments", user = ada)).hasStatus(HttpStatus.FORBIDDEN)
        comments()

        assertThat(InMemoryTelemetry.spans.finishedSpanItems.map { it.name }).contains("comments.admin.list")
    }

    private fun comments(query: String = ""): MvcTestResult = mvc.send(HttpMethod.GET, "/api/admin/comments$query")

    private fun insertPost(slug: String) {
        jdbc
            .sql(
                """
                WITH item AS (INSERT INTO content_items (kind) VALUES ('post') RETURNING id)
                INSERT INTO posts (item_id, title, slug, summary, body, published_at, visible)
                SELECT id, 'Title of ' || :slug, :slug, 'Summary', 'Body', now(), TRUE FROM item
                """,
            ).param("slug", slug)
            .update()
    }

    private fun insertComment(
        slug: String,
        userId: Long,
        body: String,
        age: String = "0 seconds",
        replyTo: Long? = null,
    ): Long =
        jdbc
            .sql(
                """
                INSERT INTO comments (item_id, user_id, thread_id, reply_to_id, body, created_at)
                SELECT item_id, :user, CAST(:replyTo AS bigint), CAST(:replyTo AS bigint), :body,
                    now() - CAST(:age AS interval)
                FROM posts WHERE slug = :slug
                RETURNING id
                """,
            ).param("slug", slug)
            .param("user", userId)
            .param("replyTo", replyTo)
            .param("body", body)
            .param("age", age)
            .query(Long::class.java)
            .single()

    private fun newUser(
        name: String,
        providerUserId: String = "list-$name",
    ): Long =
        jdbc
            .sql(
                """
                INSERT INTO users (provider, provider_user_id, display_name) VALUES ('github', :id, :name)
                RETURNING id
                """,
            ).param("id", providerUserId)
            .param("name", name)
            .query(Long::class.java)
            .single()
}
