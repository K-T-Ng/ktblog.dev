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
import org.springframework.test.web.servlet.assertj.MvcTestResult
import org.springframework.transaction.PlatformTransactionManager
import org.springframework.transaction.support.TransactionTemplate
import java.util.concurrent.CompletableFuture

private const val ADMIN_GITHUB_ID = "1001"

@SpringBootTest
@AutoConfigureMockMvc
@Import(InMemoryTelemetry::class)
class BanControllerTest(
    @Autowired private val mvc: MockMvcTester,
    @Autowired private val jdbc: JdbcClient,
    @Autowired private val transactionManager: PlatformTransactionManager,
) {
    @BeforeEach
    fun seed() {
        jdbc.sql("DELETE FROM content_items").update()
        jdbc.sql("DELETE FROM bans").update()
        jdbc.sql("DELETE FROM users WHERE provider_user_id LIKE 'ban-%'").update()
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
    fun `a ban applies to the next comment of a user who is already signed in`() {
        val ada = newUser("Ada")
        assertThat(comment(ada)).hasStatus(HttpStatus.CREATED)

        assertThat(ban(ada)).hasStatus(HttpStatus.CREATED)

        assertProblem(comment(ada), HttpStatus.FORBIDDEN, "user_banned")
    }

    @Test
    fun `a ban still applies after the user was deleted and created again`() {
        val ada = newUser("Ada")
        ban(ada)
        jdbc.sql("DELETE FROM users WHERE id = :id").param("id", ada.userId).update()

        val again = newUser("Ada")

        assertThat(again.userId).isNotEqualTo(ada.userId)
        assertProblem(comment(again), HttpStatus.FORBIDDEN, "user_banned")
    }

    @Test
    fun `the admin cannot be banned`() {
        val owner = newUser("Owner", providerUserId = ADMIN_GITHUB_ID)

        assertProblem(ban(owner, deleteContent = true), HttpStatus.FORBIDDEN, "admin_protected")

        assertThat(bans().read<Int>("$.totalItems")).isZero()
        assertThat(comment(owner)).hasStatus(HttpStatus.CREATED)
    }

    @Test
    fun `a banned user can neither edit nor like, but can still read and delete`() {
        val ada = newUser("Ada")
        val id: Int = comment(ada, "before").read("$.id")
        like(ada)
        ban(ada)

        listOf("after", "before").forEach {
            val edit = mvc.send(HttpMethod.PUT, "/api/comments/$id", """{"body": "$it"}""", user = ada)
            assertProblem(edit, HttpStatus.FORBIDDEN, "user_banned")
        }
        assertProblem(like(ada), HttpStatus.FORBIDDEN, "user_banned")
        assertProblem(unlike(ada), HttpStatus.FORBIDDEN, "user_banned")
        assertThat(engagement(ada).read<String>("$.commenting")).isEqualTo("banned")
        assertThat(engagement(ada).read<Boolean>("$.liked")).isTrue()
        assertThat(mvc.send(HttpMethod.DELETE, "/api/comments/$id", user = ada)).hasStatus(HttpStatus.NO_CONTENT)
    }

    @Test
    fun `a ban keeps what the user wrote and liked, unless the admin deletes it in the same step`() {
        val ada = newUser("Ada")
        val bob = newUser("Bob")
        comment(ada, "from Ada")
        comment(bob, "from Bob")
        like(ada)
        like(bob)

        ban(ada)
        assertContent(listOf("from Ada", "from Bob"), likes = 2)

        // Repeating the ban keeps it and still deletes.
        assertThat(ban(ada, deleteContent = true)).hasStatus(HttpStatus.CREATED)
        assertContent(listOf("from Bob"), likes = 1)
        assertThat(bans().read<Int>("$.totalItems")).isOne()
    }

    @Test
    fun `lifting a ban lets the user write again, without bringing deleted content back`() {
        val ada = newUser("Ada")
        comment(ada, "gone")
        ban(ada, deleteContent = true)
        val banId: Int = bans().read("$.items[0].id")

        assertThat(lift(banId)).hasStatus(HttpStatus.NO_CONTENT)

        assertContent(emptyList(), likes = 0)
        assertThat(comment(ada)).hasStatus(HttpStatus.CREATED)
        assertProblem(lift(banId), HttpStatus.NOT_FOUND, "ban_not_found")
    }

    @Test
    fun `bans are listed newest first, with the name only while the user exists`() {
        val ada = newUser("Ada")
        ban(ada)
        ban(newUser("Bob"))
        jdbc.sql("DELETE FROM users WHERE id = :id").param("id", ada.userId).update()

        val response = bans()

        assertThat(response.read<List<String?>>("$.items[*].displayName")).containsExactly("Bob", null)
        assertThat(response.read<Map<String, Any?>>("$.items[0]").keys)
            .containsExactlyInAnyOrder("id", "createdAt", "provider", "displayName")
        assertThat(response.read<String>("$.items[0].provider")).isEqualTo("github")
        assertThat(bans("?page=1&size=1").read<List<String?>>("$.items[*].displayName")).containsExactly(null)
        assertThat(bans("?size=51")).hasStatus(HttpStatus.BAD_REQUEST)
    }

    @Test
    fun `a user who no longer exists cannot be banned`() {
        val gone = newUser("Gone")
        jdbc.sql("DELETE FROM users WHERE id = :id").param("id", gone.userId).update()

        assertProblem(ban(gone), HttpStatus.NOT_FOUND, "ban_target_not_found")
    }

    @Test
    fun `only the admin manages bans`() {
        val ada = newUser("Ada")

        listOf(
            mvc.send(HttpMethod.POST, "/api/admin/bans", """{"userId": ${ada.userId}}""", user = ada),
            mvc.send(HttpMethod.DELETE, "/api/admin/bans/1", user = ada),
            mvc.send(HttpMethod.GET, "/api/admin/bans", user = ada),
        ).forEach { assertThat(it).hasStatus(HttpStatus.FORBIDDEN) }
        assertThat(mvc.send(HttpMethod.POST, "/api/admin/bans", "{}")).hasStatus(HttpStatus.BAD_REQUEST)
    }

    @Test
    fun `a like that is under way cannot escape the deleting of a ban`() {
        val ada = newUser("Ada")

        // Holding the user's row makes the ban and then the like wait, in this order.
        val requests =
            checkNotNull(
                TransactionTemplate(transactionManager).execute {
                    jdbc
                        .sql("SELECT id FROM users WHERE id = :id FOR UPDATE")
                        .param("id", ada.userId)
                        .query()
                        .listOfRows()
                    val banned = CompletableFuture.supplyAsync { ban(ada, deleteContent = true).response.status }
                    awaitLockWaits(1)
                    val liked = CompletableFuture.supplyAsync { like(ada).response.status }
                    awaitLockWaits(2)
                    listOf(banned, liked)
                },
            )

        assertThat(requests.map { it.join() }).containsExactly(201, 403)
        assertContent(emptyList(), likes = 0)
    }

    @Test
    fun `banning, lifting and listing are observed`() {
        val ada = newUser("Ada")
        InMemoryTelemetry.spans.reset()

        ban(ada)
        lift(bans().read("$.items[0].id"))

        val spans = InMemoryTelemetry.spans.finishedSpanItems
        val create = spans.single { it.name == "ban.create" }
        assertThat(create.attribute("outcome")).isEqualTo("committed")
        assertThat(create.attribute("user.id")).isEqualTo(ada.userId.toString())
        assertThat(spans.single { it.name == "ban.delete" }.attribute("outcome")).isEqualTo("committed")
        assertThat(spans.map { it.name }).contains("bans.list")
    }

    private fun awaitLockWaits(count: Int) =
        awaitBlocked(count) {
            jdbc.countOnNewConnection(
                "SELECT count(*) FROM pg_stat_activity " +
                    "WHERE datname = current_database() AND wait_event_type = 'Lock'",
            )
        }

    private fun assertContent(
        comments: List<String>,
        likes: Int,
    ) {
        val list = mvc.get().uri("/api/posts/visible/comments").exchange()
        assertThat(list.read<List<String>>("$.threads[*].comment.body")).isEqualTo(comments)
        assertThat(engagement(null).read<Int>("$.likeCount")).isEqualTo(likes)
    }

    private fun engagement(viewer: Authentication?): MvcTestResult {
        val request = mvc.get().uri("/api/posts/visible/engagement")
        viewer?.let { request.with(authentication(it)) }
        return request.exchange()
    }

    private fun like(user: Authentication) = mvc.send(HttpMethod.PUT, "/api/posts/visible/like", user = user)

    private fun unlike(user: Authentication) = mvc.send(HttpMethod.DELETE, "/api/posts/visible/like", user = user)

    private fun bans(query: String = ""): MvcTestResult = mvc.send(HttpMethod.GET, "/api/admin/bans$query")

    private fun lift(banId: Int) = mvc.send(HttpMethod.DELETE, "/api/admin/bans/$banId")

    private fun ban(
        user: Authentication,
        deleteContent: Boolean = false,
    ): MvcTestResult =
        mvc.send(HttpMethod.POST, "/api/admin/bans", """{"userId": ${user.userId}, "deleteContent": $deleteContent}""")

    private fun comment(
        user: Authentication,
        body: String = "Hello",
    ): MvcTestResult = mvc.send(HttpMethod.POST, "/api/posts/visible/comments", """{"body": "$body"}""", user = user)

    private fun newUser(
        name: String,
        providerUserId: String = "ban-$name",
    ) = signedIn(
        admin = false,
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
}
